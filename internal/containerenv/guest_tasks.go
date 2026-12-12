package containerenv

import (
	"context"
	"fmt"
	"strconv"
	"time"
)

// The workspace account keeps UID 1000 even when InstallAccess renames it.
// Leave room for system services under the container's shared PID budget.
const guestUserTasks = PIDLimit / 2

// A late runtime drop-in overrides an old 50-TasksMax.conf without modifying
// the user's persistent settings. The container mounts /run as tmpfs.
const guestTasksScript = `set -eu
limit=$1
unit=user-1000.slice
dir=/run/systemd/system/$unit.d
mkdir -p "$dir"
printf '[Slice]\nTasksMax=%s\n' "$limit" > "$dir/90-cage-tasks.conf"

# Docker returns from start before the guest system manager is ready.
tries=0
until systemctl show --property=Version --value >/dev/null 2>&1; do
    tries=$((tries+1))
    if [ "$tries" -ge 50 ]; then
        echo "guest systemd did not start" >&2
        exit 1
    fi
    sleep 0.2
done
systemctl daemon-reload
actual=$(systemctl show "$unit" --property=TasksMax --value)
if [ "$actual" != "$limit" ]; then
    echo "$unit TasksMax=$actual, expected $limit" >&2
    exit 1
fi
# The user slice may only be created at the first SSH login.
for file in /sys/fs/cgroup/user.slice/pids.max /sys/fs/cgroup/user.slice/$unit/pids.max; do
    [ -f "$file" ] || continue
    actual=$(cat "$file")
    if [ "$actual" != max ] && [ "$actual" -lt "$limit" ]; then
        echo "$file=$actual, expected at least $limit" >&2
        exit 1
    fi
done
`

func (r *Runtime) configureGuestTasks(ctx context.Context, containerID string) error {
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	_, err := r.output(ctx, "exec", "--user", "0", containerID, "/bin/sh", "-c",
		guestTasksScript, "sh", strconv.Itoa(guestUserTasks))
	if err != nil {
		return fmt.Errorf("无法核验客机 user-1000.slice 的任务上限 %d: %w", guestUserTasks, err)
	}
	return nil
}

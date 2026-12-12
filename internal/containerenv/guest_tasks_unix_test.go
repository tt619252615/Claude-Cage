//go:build !windows

package containerenv

import (
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func TestGuestTaskLimitOnColdStart(t *testing.T) {
	// Run the guest script against a temporary root, never the host manager.
	script := strings.NewReplacer("/run/systemd/", "./run/systemd/", "/sys/fs/", "./sys/fs/").Replace(guestTasksScript)
	const manager = `
systemctl() {
    case "$*" in
        "show --property=Version --value") echo 257 ;;
        "daemon-reload") [ "$RELOAD" = ok ] && touch reloaded ;;
        "show user-1000.slice --property=TasksMax --value") test -f reloaded && echo "$LIMIT" ;;
        *) exit 2 ;;
    esac
}
`
	for _, test := range []struct {
		name, reload, limit, parent, user, failure string
	}{
		{"before first login", "ok", "8192", "", "", ""},
		{"active", "ok", "8192", "max", "8192", ""},
		{"old override", "ok", "544", "max", "544", "TasksMax=544"},
		{"lower parent", "ok", "8192", "4096", "8192", "user.slice/pids.max=4096"},
		{"stale kernel limit", "ok", "8192", "max", "544", "user-1000.slice/pids.max=544"},
		{"reload failed", "fail", "8192", "", "", "exit status"},
	} {
		t.Run(test.name, func(t *testing.T) {
			dir := t.TempDir()
			for path, value := range map[string]string{"user.slice": test.parent, "user.slice/user-1000.slice": test.user} {
				if value == "" {
					continue
				}
				cgroup := filepath.Join(dir, "sys/fs/cgroup", path)
				if err := os.MkdirAll(cgroup, 0755); err != nil {
					t.Fatal(err)
				}
				if err := os.WriteFile(filepath.Join(cgroup, "pids.max"), []byte(value), 0644); err != nil {
					t.Fatal(err)
				}
			}
			cmd := exec.Command("/bin/sh", "-c", manager+script, "sh", strconv.Itoa(guestUserTasks))
			cmd.Dir = dir
			cmd.Env = []string{"PATH=" + os.Getenv("PATH"), "LIMIT=" + test.limit, "RELOAD=" + test.reload}
			out, err := cmd.CombinedOutput()
			if test.failure != "" {
				if err == nil || !strings.Contains(string(out)+err.Error(), test.failure) {
					t.Fatalf("expected %s, got %s %v", test.failure, out, err)
				}
				return
			}
			if err != nil {
				t.Fatalf("%s %v", out, err)
			}
			data, err := os.ReadFile(filepath.Join(dir, "run/systemd/system/user-1000.slice.d/90-cage-tasks.conf"))
			if err != nil || string(data) != "[Slice]\nTasksMax=8192\n" {
				t.Fatalf("runtime drop-in %q: %v", data, err)
			}
		})
	}
}

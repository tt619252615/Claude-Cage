package main

import (
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"time"

	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"
)

// Count UDP before authentication without retaining addresses or payloads.
type monitor struct {
	conn.Bind
	packets, replies, sendErrors, accepted, connected atomic.Uint64
	lastUDP                                           atomic.Int64
}

func (m *monitor) Open(port uint16) ([]conn.ReceiveFunc, uint16, error) {
	fns, port, err := m.Bind.Open(port)
	for i, receive := range fns {
		fns[i] = func(bufs [][]byte, sizes []int, eps []conn.Endpoint) (int, error) {
			n, err := receive(bufs, sizes, eps)
			if n > 0 {
				m.packets.Add(uint64(n))
				m.lastUDP.Store(time.Now().Unix())
			}
			return n, err
		}
	}
	return fns, port, err
}

func (m *monitor) Send(bufs [][]byte, ep conn.Endpoint) error {
	err := m.Bind.Send(bufs, ep)
	if err != nil {
		m.sendErrors.Add(1)
	} else {
		m.replies.Add(uint64(len(bufs)))
	}
	return err
}

func timestamp(sec int64) string {
	if sec <= 0 {
		return "none"
	}
	return time.Unix(sec, 0).Format(time.RFC3339)
}

// UAPI also contains key material. Only display the three numeric counters.
func metrics(state string) string {
	var last, rx, tx int64
	for line := range strings.SplitSeq(state, "\n") {
		field, value, _ := strings.Cut(line, "=")
		switch field {
		case "last_handshake_time_sec":
			last, _ = strconv.ParseInt(value, 10, 64)
		case "rx_bytes":
			rx, _ = strconv.ParseInt(value, 10, 64)
		case "tx_bytes":
			tx, _ = strconv.ParseInt(value, 10, 64)
		}
	}
	return fmt.Sprintf("handshake=%s rx_bytes=%d tx_bytes=%d", timestamp(last), rx, tx)
}

func statusPath() string {
	return filepath.Join("/run/user", strconv.Itoa(os.Getuid()), "cage-phone-vpn", "status.sock")
}

func showStatus() {
	c := must(net.DialTimeout("unix", statusPath(), time.Second))
	defer c.Close()
	c.SetReadDeadline(time.Now().Add(2 * time.Second))
	must(io.Copy(os.Stdout, io.LimitReader(c, 1024)))
}

func (m *monitor) serveStatus(dev *device.Device) {
	listener := must(net.Listen("unix", statusPath()))
	defer listener.Close()
	started := time.Now().Format(time.RFC3339)
	for {
		c, err := listener.Accept()
		if err != nil {
			return
		}
		c.SetWriteDeadline(time.Now().Add(time.Second))
		if state, err := dev.IpcGet(); err == nil {
			fmt.Fprintf(c, "started=%s udp_received=%d last_udp=%s udp_sent=%d send_errors=%d\n%s\nweb_connections=%d forwarded=%d\n", started, m.packets.Load(), timestamp(m.lastUDP.Load()), m.replies.Load(), m.sendErrors.Load(), metrics(state), m.accepted.Load(), m.connected.Load())
		}
		c.Close()
	}
}

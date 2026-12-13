package main

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"fmt"
	"net"
	"net/netip"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestPairingKeys(t *testing.T) {
	path := filepath.Join(t.TempDir(), "phone", "keys")
	initialize(path)
	info := must(os.Stat(path))
	if info.Mode().Perm() != 0600 || info.Size() != 64 {
		t.Fatal("wrong key permissions or size")
	}
	before := must(os.ReadFile(path))
	initialize(path)
	if !bytes.Equal(before, must(os.ReadFile(path))) {
		t.Fatal("reinstall changed the pairing keys")
	}
}

func TestPeerIsolation(t *testing.T) {
	// Standalone ephemeral peers, independent of the user's service and keys.
	socket := must(net.ListenUDP("udp6", &net.UDPAddr{IP: net.IPv6loopback}))
	endpoint := socket.LocalAddr().String()
	port := socket.LocalAddr().(*net.UDPAddr).Port
	socket.Close()
	key := func() *ecdh.PrivateKey { return must(ecdh.X25519().GenerateKey(rand.Reader)) }
	server, paired, unknown := key(), key(), key()
	addr := netip.MustParseAddr("10.199.79.1")
	mon := &monitor{Bind: &ipv6Bind{addr: netip.IPv6Loopback()}}
	stack, dev := startTunnel(addr, phone, server, paired, port, "", mon)
	defer dev.Close()
	listener := must(stack.ListenTCPAddrPort(netip.AddrPortFrom(addr, 17779)))
	defer listener.Close()
	go func() {
		for {
			c, err := listener.Accept()
			if err != nil {
				return
			}
			c.Close()
		}
	}()
	for _, k := range []*ecdh.PrivateKey{unknown, paired} {
		client, peer := tunnel(phone, addr, k, server, 0, endpoint)
		ctx, cancel := context.WithTimeout(context.Background(), 1500*time.Millisecond)
		c, err := client.DialContext(ctx, "tcp", fmt.Sprintf("%s:17779", addr))
		if err == nil {
			c.Close()
		}
		cancel()
		peer.Close()
		if mon.packets.Load() == 0 {
			t.Fatal("no packet count")
		}
		if k == unknown && mon.replies.Load() != 0 {
			t.Fatal("reply to unknown client")
		}
		if k == paired && mon.replies.Load() == 0 {
			t.Fatal("no reply to paired client")
		}
		if k == unknown && err == nil {
			t.Fatal("unknown client connected")
		}
		if k == paired && err != nil {
			t.Fatal("paired client failed", err)
		}
	}
}

func TestMetrics(t *testing.T) {
	state := "private_key=secret\nendpoint=private\npublic_key=private\nrx_bytes=32\ntx_bytes=73\nlast_handshake_time_sec=0\n"
	if metrics(state) != "handshake=none rx_bytes=32 tx_bytes=73" {
		t.Error("unexpected metrics")
	}
}

func TestPublicAddress(t *testing.T) {
	data := []byte(`[
		{"ifname":"vpn","addr_info":[{"local":"2001:db8::1","preferred_life_time":800}]},
		{"ifname":"lan0","addr_info":[{"local":"192.168.50.10"},{"local":"2001:db8::2","preferred_life_time":800},
		{"local":"2001:db8::3","temporary":true,"preferred_life_time":800,"prefixlen":128}]}
	]`)
	lan := netip.MustParseAddr("192.168.50.10")
	if got := publicAddress(data, lan, ""); got.String() != "2001:db8::2" {
		t.Fatal(got)
	}
	if got := publicAddress(data, lan, "vpn"); got.String() != "2001:db8::1" {
		t.Fatal(got)
	}
	if publicAddress(data, lan, "other").IsValid() {
		t.Fatal("unexpected fallback")
	}
}

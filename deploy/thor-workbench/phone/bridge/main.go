// Encrypted access to one existing HTTPS listener. No kernel interface or routing.
package main

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/netip"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"
	"golang.zx2c4.com/wireguard/tun/netstack"
)

const port = 51879

var phone = netip.MustParseAddr("10.199.79.2")

func must[T any](value T, err error) T {
	if err != nil {
		log.Fatal(err)
	}
	return value
}

func initialize(path string) {
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		log.Fatal(err)
	}
	if _, err := os.Lstat(path); err == nil {
		return
	}
	var raw [64]byte
	rand.Read(raw[:])
	for _, k := range [][]byte{raw[:32], raw[32:]} {
		k[0] &= 248
		k[31] = k[31]&127 | 64
	}
	f := must(os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600))
	must(f.Write(raw[:]))
	if err := f.Close(); err != nil {
		log.Fatal(err)
	}
}

func tunnel(addr, peer netip.Addr, key, remote *ecdh.PrivateKey, listen int, endpoint string) (*netstack.Net, *device.Device) {
	return startTunnel(addr, peer, key, remote, listen, endpoint, conn.NewDefaultBind())
}

func startTunnel(addr, peer netip.Addr, key, remote *ecdh.PrivateKey, listen int, endpoint string, bind conn.Bind) (*netstack.Net, *device.Device) {
	tun, stack, err := netstack.CreateNetTUN([]netip.Addr{addr}, nil, 1280)
	if err != nil {
		log.Fatal(err)
	}
	dev := device.NewDevice(tun, bind, device.NewLogger(device.LogLevelSilent, ""))
	config := fmt.Sprintf("private_key=%x\nlisten_port=%d\npublic_key=%x\nallowed_ip=%s/32\n", key.Bytes(), listen, remote.PublicKey().Bytes(), peer)
	if endpoint != "" {
		config += "endpoint=" + endpoint + "\n"
	}
	if dev.IpcSet(config) != nil || dev.Up() != nil {
		log.Fatal("Cannot start WireGuard")
	}
	return stack, dev
}

func (m *monitor) proxy(client net.Conn, dst string) {
	defer client.Close()
	upstream, err := net.DialTimeout("tcp4", dst, 4*time.Second)
	if err != nil {
		return
	}
	m.connected.Add(1)
	defer upstream.Close()
	deadline := time.Now().Add(15 * time.Minute)
	client.SetDeadline(deadline)
	upstream.SetDeadline(deadline)
	go func() {
		io.Copy(upstream, client)
		upstream.(*net.TCPConn).CloseWrite()
	}()
	io.Copy(client, upstream)
}

func serve(dst netip.AddrPort, server, client *ecdh.PrivateKey) {
	host := endpoint(dst.Addr()).Addr()
	m := &monitor{Bind: &ipv6Bind{addr: host}}
	stack, dev := startTunnel(dst.Addr(), phone, server, client, port, "", m)
	go m.serveStatus(dev)
	go func() {
		for range time.Tick(time.Minute) {
			if endpoint(dst.Addr()).Addr() != host {
				log.Fatal("IPv6 address changed, rebinding")
			}
		}
	}()
	defer dev.Close()
	listener := must(stack.ListenTCPAddrPort(dst))
	defer listener.Close()
	for {
		c := must(listener.Accept())
		m.accepted.Add(1)
		go m.proxy(c, dst.String())
	}
}

// Only for initial deployment verification, before the iPhone connects.
func check(dst netip.AddrPort, server, client *ecdh.PrivateKey, cert string) {
	stack, dev := tunnel(phone, dst.Addr(), client, server, 0, endpoint(dst.Addr()).String())
	defer dev.Close()
	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(must(os.ReadFile(cert))) {
		log.Fatal("Invalid certificate")
	}
	transport := &http.Transport{DialContext: stack.DialContext, TLSClientConfig: &tls.Config{RootCAs: pool}}
	defer transport.CloseIdleConnections()
	httpClient := &http.Client{Transport: transport, Timeout: 7 * time.Second}
	url := "https://" + dst.String()
	res := must(httpClient.Get(url + "/"))
	res.Body.Close()
	if res.StatusCode != 200 {
		log.Fatal("Unexpected Web UI response")
	}
	req := must(http.NewRequest("POST", url+"/api/state", strings.NewReader("{}")))
	req.Header.Set("Origin", url)
	req.Header.Set("X-Herdr-Mobile", "1")
	req.Header.Set("Content-Type", "application/json")
	res = must(httpClient.Do(req))
	res.Body.Close()
	if res.StatusCode != 401 {
		log.Fatal("Missing Cage login challenge")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if c, e := stack.DialContext(ctx, "tcp", netip.AddrPortFrom(dst.Addr(), 17777).String()); e == nil {
		c.Close()
		log.Fatal("Unexpected desktop access")
	}
	fmt.Println("Encrypted IPv6 handshake and pinned HTTPS passed. Cage requires login. Desktop unavailable through tunnel.")
}

func endpoint(lan netip.Addr) netip.AddrPort {
	path := filepath.Join(must(os.UserHomeDir()), ".config/cage-phone/interface")
	override, err := os.ReadFile(path)
	if err != nil && !os.IsNotExist(err) {
		log.Fatal(err)
	}
	data := must(exec.Command("ip", "-j", "addr", "show").Output())
	selected := publicAddress(data, lan, strings.TrimSpace(string(override)))
	if !selected.IsValid() {
		log.Fatal("No stable public IPv6 on LAN interface. Check ~/.config/cage-phone/interface")
	}
	return netip.AddrPortFrom(selected, port)
}

func publicAddress(data []byte, lan netip.Addr, name string) netip.Addr {
	var interfaces []struct {
		Name      string `json:"ifname"`
		Addresses []struct {
			Local      string `json:"local"`
			Temporary  bool   `json:"temporary"`
			Deprecated bool   `json:"deprecated"`
			Valid      int    `json:"preferred_life_time"`
			Bits       int    `json:"prefixlen"`
		} `json:"addr_info"`
	}
	if json.Unmarshal(data, &interfaces) != nil {
		return netip.Addr{}
	}
	var selected netip.Addr
	for _, i := range interfaces {
		match := i.Name == name
		if name == "" {
			match = false
			for _, v := range i.Addresses {
				if v.Local == lan.String() {
					match = true
					break
				}
			}
		}
		if !match {
			continue
		}
		for _, v := range i.Addresses {
			addr, err := netip.ParseAddr(v.Local)
			if err != nil || !netip.MustParsePrefix("2000::/3").Contains(addr) || v.Temporary || v.Deprecated || v.Valid == 0 {
				continue
			}
			if !selected.IsValid() || v.Bits == 128 {
				selected = addr
			}
		}
	}
	return selected
}

func qr(addr netip.Addr, server, client *ecdh.PrivateKey) {
	if must(os.Stdout.Stat()).Mode()&os.ModeCharDevice == 0 {
		log.Fatal("Only display pairing QR in a private terminal")
	}
	host := endpoint(addr)
	fmt.Printf("iPhone WireGuard 配对码, 含设备私钥, 请勿分享. 公网入口 %s\n", host)
	var config bytes.Buffer
	fmt.Fprintf(&config, "[Interface]\nPrivateKey = %s\nAddress = %s/32\nMTU = 1280\n\n[Peer]\nPublicKey = %s\nAllowedIPs = %s/32\nEndpoint = %s\nPersistentKeepalive = 25\n", base64.StdEncoding.EncodeToString(client.Bytes()), phone, base64.StdEncoding.EncodeToString(server.PublicKey().Bytes()), addr, host)
	qr, err := exec.LookPath("qrencode")
	if err != nil {
		paths := must(filepath.Glob("/nix/store/*-qrencode-*-bin/bin/qrencode"))
		if len(paths) == 0 {
			log.Fatal("Install qrencode first")
		}
		qr = paths[0]
	}
	cmd := exec.Command(qr, "-t", "UTF8", "-m", "3", "-l", "L")
	cmd.Stdin = &config
	cmd.Stdout = os.Stdout
	if err := cmd.Run(); err != nil {
		log.Fatal(err)
	}
}

func main() {
	home := must(os.UserHomeDir())
	path := filepath.Join(home, ".config/cage-phone/wireguard.keys")
	dir := filepath.Join(home, ".config/cage-launcher")
	var cfg struct{ Listen string }
	if json.Unmarshal(must(os.ReadFile(filepath.Join(dir, "lan.json"))), &cfg) != nil {
		log.Fatal("Invalid LAN settings")
	}
	addr := must(netip.ParseAddrPort(cfg.Listen)).Addr()
	if !addr.IsPrivate() || !addr.Is4() {
		log.Fatal("Non-private address")
	}
	dst := netip.AddrPortFrom(addr, 17779)
	action := "qr"
	if len(os.Args) > 1 {
		action = os.Args[1]
	}
	if action == "status" {
		showStatus()
		return
	}
	if action == "init" {
		initialize(path)
		return
	}
	if action == "endpoint" {
		fmt.Println(endpoint(addr))
		return
	}
	info := must(os.Lstat(path))
	if !info.Mode().IsRegular() || info.Mode().Perm()&0077 != 0 || info.Size() != 64 {
		log.Fatal("Invalid key file")
	}
	keys := must(os.ReadFile(path))
	server := must(ecdh.X25519().NewPrivateKey(keys[:32]))
	client := must(ecdh.X25519().NewPrivateKey(keys[32:]))
	switch action {
	case "serve":
		serve(dst, server, client)
	case "check":
		check(dst, server, client, filepath.Join(dir, "tls/server.crt"))
	case "qr":
		qr(addr, server, client)
	default:
		log.Fatal("Expected qr, status or endpoint")
	}
}

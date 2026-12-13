package main

import (
	"net"
	"net/netip"
	"sync/atomic"
	"syscall"

	"golang.zx2c4.com/wireguard/conn"
)

// Thor's policy routes packets from an unspecified IPv6 source into Meta.
// Bind to the advertised address before the kernel selects the return route.
type ipv6Bind struct {
	addr   netip.Addr
	socket atomic.Pointer[net.UDPConn]
}

func (b *ipv6Bind) Open(port uint16) ([]conn.ReceiveFunc, uint16, error) {
	local := netip.AddrPortFrom(b.addr, port)
	s, err := net.ListenUDP("udp6", net.UDPAddrFromAddrPort(local))
	if err != nil {
		return nil, 0, err
	}
	if !b.socket.CompareAndSwap(nil, s) {
		s.Close()
		return nil, 0, conn.ErrBindAlreadyOpen
	}
	receive := func(bufs [][]byte, sizes []int, eps []conn.Endpoint) (int, error) {
		n, from, err := s.ReadFromUDPAddrPort(bufs[0])
		if err != nil {
			return 0, err
		}
		sizes[0] = n
		eps[0] = &conn.StdNetEndpoint{AddrPort: from}
		return 1, nil
	}
	return []conn.ReceiveFunc{receive}, s.LocalAddr().(*net.UDPAddr).AddrPort().Port(), nil
}

func (b *ipv6Bind) Send(bufs [][]byte, ep conn.Endpoint) error {
	s := b.socket.Load()
	if s == nil {
		return net.ErrClosed
	}
	peer, ok := ep.(*conn.StdNetEndpoint)
	if !ok {
		return conn.ErrWrongEndpointType
	}
	for _, data := range bufs {
		if _, err := s.WriteToUDPAddrPort(data, peer.AddrPort); err != nil {
			return err
		}
	}
	return nil
}

func (b *ipv6Bind) Close() error {
	if s := b.socket.Swap(nil); s != nil {
		return s.Close()
	}
	return nil
}
func (*ipv6Bind) BatchSize() int { return 1 }
func (*ipv6Bind) SetMark(mark uint32) error {
	if mark != 0 {
		return syscall.ENOTSUP
	}
	return nil
}
func (*ipv6Bind) ParseEndpoint(s string) (conn.Endpoint, error) {
	endpoint, err := netip.ParseAddrPort(s)
	if err != nil {
		return nil, err
	}
	return &conn.StdNetEndpoint{AddrPort: endpoint}, nil
}

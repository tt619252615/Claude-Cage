package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"embed"
	"encoding/json"
	"encoding/pem"
	"flag"
	"fmt"
	"io"
	"log"
	"math/big"
	"net"
	"net/http"
	"net/http/httputil"
	"net/netip"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"
)

const backendOrigin = "http://localhost:17777"

const terminalPastePath = "/cage-lan/terminal-paste.js"

const webTranslationPath = "/cage-lan/translate"
const webTranslationScriptPath = "/cage-lan/translation-panel.js"
const webTranslationStylePath = "/cage-lan/translation-panel.css"
const herdrStylePath = "/cage-lan/herdr-themes.css"

//go:embed terminal-paste.js
var terminalPasteJS []byte

//go:embed translation-panel.js
var translationPanelJS []byte

//go:embed translation-panel.css
var translationPanelCSS []byte

const galleryStylePath = "/cage-lan/scene-gallery.css"

//go:embed scene-gallery.css
var sceneGalleryCSS []byte

//go:embed herdr-themes.css
var herdrThemeCSS []byte

//go:embed CascadiaMono-2407.24.woff2
var terminalFont []byte

//go:embed CascadiaMono-LICENSE.txt
var terminalFontLicense []byte

//go:embed herdr-*.webp
var herdrImages embed.FS

//go:embed butterfly.svg bolt.svg lyre.svg aurora.svg bamboo.svg teacup.svg eclipse.svg firework.svg jellyfish.svg rabbit.svg
//go:embed sakura.svg beacon.svg maple.svg note.svg
//go:embed snowflake.svg firefly.svg sail.svg cube.svg orbit.svg twins.svg whale.svg lantern.svg
//go:embed claude.svg codex.svg starlight.svg paper-swallow.svg window.svg moon.svg letter.svg book.svg
var workbenchIcons embed.FS

type config struct {
	Listen     string         `json:"listen"`
	AllowCIDRs []string       `json:"allow_cidrs"`
	HerdrTTYs  map[string]int `json:"herdr_ttys"`
	herdrState string
}

func (c config) validate() ([]netip.Prefix, error) {
	addr, err := netip.ParseAddrPort(c.Listen)
	if err != nil || !addr.Addr().Is4() || !addr.Addr().IsPrivate() || addr.Port() == 0 {
		return nil, fmt.Errorf("listen must use a private IPv4 address and port")
	}
	var allowed []netip.Prefix
	includesListener := false
	for _, cidr := range c.AllowCIDRs {
		prefix, err := netip.ParsePrefix(cidr)
		if err != nil || !prefix.Addr().Is4() || !prefix.Addr().IsPrivate() || prefix.Bits() < 16 {
			return nil, fmt.Errorf("allow_cidrs must contain private IPv4 LAN subnets, /16 or smaller")
		}
		allowed = append(allowed, prefix.Masked())
		includesListener = includesListener || prefix.Contains(addr.Addr())
	}
	if !includesListener {
		return nil, fmt.Errorf("allow_cidrs must include the listening address")
	}
	return allowed, nil
}

func main() {
	home, err := os.UserHomeDir()
	if err != nil {
		log.Fatal(err)
	}
	configPath := flag.String("config", filepath.Join(home, ".config/cage-launcher/lan.json"), "LAN configuration file")
	flag.Parse()
	data, err := os.ReadFile(*configPath)
	if err != nil {
		log.Fatal(err)
	}
	var c config
	if err := json.Unmarshal(data, &c); err != nil {
		log.Fatal(err)
	}
	c.herdrState = filepath.Join(filepath.Dir(*configPath), "herdr-views.json")
	allowed, err := c.validate()
	if err != nil {
		log.Fatal(err)
	}
	cert, key, err := certificate(filepath.Join(filepath.Dir(*configPath), "tls"), strings.Split(c.Listen, ":")[0])
	if err != nil {
		log.Fatal(err)
	}
	backend, _ := url.Parse("http://127.0.0.1:17777")
	translator := newWebTranslator(backend, filepath.Join(home, ".config/cage-translator/client-host.json"))
	server := &http.Server{
		Addr:              c.Listen,
		Handler:           lanHandler(c, allowed, backend, translator),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       90 * time.Second,
		MaxHeaderBytes:    64 << 10,
		TLSConfig:         &tls.Config{MinVersion: tls.VersionTLS12},
		// Cage uses classic WebSocket upgrades, so this entry serves HTTP/1.1.
		TLSNextProto: map[string]func(*http.Server, *tls.Conn, http.Handler){},
	}
	log.Printf("Cage LAN entry listening on https://%s; allowed subnets %v", c.Listen, allowed)
	log.Fatal(server.ListenAndServeTLS(cert, key))
}

func lanHandler(c config, allowed []netip.Prefix, backend *url.URL, translator http.Handler) http.Handler {
	publicOrigin := "https://" + c.Listen
	herdr := newHerdrViews(c.herdrState, c.HerdrTTYs)
	proxy := &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(backend)
			if r.In.URL.Path == terminalBundlePath {
				r.Out.Header.Del("If-None-Match")
				r.Out.Header.Del("If-Modified-Since")
				r.Out.Header.Del("Range")
			}
			r.Out.Host = "localhost:17777"
			if r.In.Header.Get("Origin") != "" {
				r.Out.Header.Set("Origin", backendOrigin)
			}
			if r.In.URL.Path == "/" || r.In.URL.Path == "/index.html" || r.In.URL.Path == terminalBundlePath {
				r.Out.Header.Set("Accept-Encoding", "identity")
			}
		},
		Transport: &http.Transport{
			Proxy:                 nil,
			DialContext:           (&net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second}).DialContext,
			ResponseHeaderTimeout: 60 * time.Second,
			IdleConnTimeout:       90 * time.Second,
		},
		ModifyResponse: func(r *http.Response) error {
			csp := r.Header.Get("Content-Security-Policy")
			if csp != "" {
				r.Header.Set("Content-Security-Policy", strings.ReplaceAll(csp, "ws://localhost:17777", "wss://"+c.Listen))
			}
			cookies := r.Cookies()
			if len(cookies) > 0 {
				r.Header.Del("Set-Cookie")
				for _, cookie := range cookies {
					cookie.Secure = true
					r.Header.Add("Set-Cookie", cookie.String())
				}
			}
			if location, err := r.Location(); err == nil && location.Scheme+"://"+location.Host == backendOrigin {
				location.Scheme, location.Host = "https", c.Listen
				r.Header.Set("Location", location.String())
			}
			if r.Request.URL.Path == terminalBundlePath {
				return patchTerminalBundle(r)
			}
			herdr.decorate(r)
			return injectTerminalPaste(r)
		},
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			// Request URLs, cookies and bodies can contain credentials; never log them.
			http.Error(w, "Cage backend unavailable", http.StatusBadGateway)
		},
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		peer, _, err := net.SplitHostPort(r.RemoteAddr)
		ip, parseErr := netip.ParseAddr(peer)
		peerAllowed := false
		if err == nil && parseErr == nil {
			for _, prefix := range allowed {
				if prefix.Contains(ip.Unmap()) {
					peerAllowed = true
					break
				}
			}
		}
		if !peerAllowed {
			http.Error(w, "LAN access only", http.StatusForbidden)
			return
		}
		if r.Host != c.Listen {
			http.Error(w, "Host refused", http.StatusForbidden)
			return
		}
		origin := r.Header.Get("Origin")
		websocket := strings.EqualFold(r.Header.Get("Upgrade"), "websocket")
		if (origin != "" && origin != publicOrigin) || ((r.Method != "GET" && r.Method != "HEAD" || websocket) && origin != publicOrigin) {
			http.Error(w, "Origin refused", http.StatusForbidden)
			return
		}
		if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			http.Error(w, "Cross-site access refused", http.StatusForbidden)
			return
		}
		p := path.Clean("/" + strings.TrimPrefix(r.URL.Path, "/"))
		if p == "/api/launch" || p == "/api/handoff" || p == "/api/desktop-owner" || p == "/api/desktop-local" || strings.HasPrefix(p, "/api/desktop-local/") {
			http.Error(w, "Local launcher route", http.StatusForbidden)
			return
		}
		if r.URL.Path == webTranslationPath {
			if translator == nil {
				translationError(w, http.StatusServiceUnavailable, "本地翻译服务暂不可用.")
				return
			}
			translator.ServeHTTP(w, r)
			return
		}
		if id, ok := strings.CutPrefix(p, "/cage-lan/herdr-redraw/"); ok {
			herdr.serve(w, r, backend, proxy.Transport, id)
			return
		}
		var asset []byte
		var contentType string
		switch r.URL.Path {
		case terminalPastePath:
			asset, contentType = terminalPasteJS, "text/javascript; charset=utf-8"
		case webTranslationScriptPath:
			asset, contentType = translationPanelJS, "text/javascript; charset=utf-8"
		case webTranslationStylePath:
			asset, contentType = translationPanelCSS, "text/css; charset=utf-8"
		case "/cage-lan/CascadiaMono-2407.24.woff2":
			asset, contentType = terminalFont, "font/woff2"
		case "/cage-lan/CascadiaMono-LICENSE.txt":
			asset, contentType = terminalFontLicense, "text/plain; charset=utf-8"
		case galleryStylePath:
			asset, contentType = sceneGalleryCSS, "text/css; charset=utf-8"
		case herdrStylePath:
			asset, contentType = herdrThemeCSS, "text/css; charset=utf-8"
		default:
			if name, ok := strings.CutPrefix(r.URL.Path, "/cage-lan/"); ok && !strings.Contains(name, "/") {
				switch path.Ext(name) {
				case ".svg":
					asset = sceneIcons[name]
					if asset == nil {
						asset, _ = workbenchIcons.ReadFile(name)
					}
					contentType = "image/svg+xml"
				case ".webp":
					asset, _ = herdrImages.ReadFile(name)
					if asset == nil {
						asset, _ = sceneImages.ReadFile("gallery/" + name)
					}
					contentType = "image/webp"
				}
			}
		}
		if asset != nil {
			if r.Method != "GET" && r.Method != "HEAD" {
				w.Header().Set("Allow", "GET, HEAD")
				http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
				return
			}
			w.Header().Set("Content-Type", contentType)
			w.Header().Set("Content-Length", fmt.Sprint(len(asset)))
			if contentType == "font/woff2" || (contentType == "image/webp" && (strings.HasSuffix(r.URL.Path, "-v2.webp") || strings.HasSuffix(r.URL.Path, "-v3.webp"))) {
				w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
			}
			if r.Method != http.MethodHead {
				w.Write(asset)
			}
			return
		}
		proxy.ServeHTTP(w, r)
	})
}

func injectTerminalPaste(r *http.Response) error {
	if r.StatusCode != http.StatusOK || (r.Request.URL.Path != "/" && r.Request.URL.Path != "/index.html") ||
		!strings.HasPrefix(r.Header.Get("Content-Type"), "text/html") {
		return nil
	}
	if encoding := r.Header.Get("Content-Encoding"); encoding != "" && encoding != "identity" {
		return fmt.Errorf("unexpected workbench HTML encoding")
	}
	defer r.Body.Close()
	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20+1))
	if err != nil {
		return err
	}
	if len(body) > 1<<20 || !strings.Contains(string(body), "<head>") {
		return fmt.Errorf("unexpected workbench HTML document")
	}
	// Load before Cage's module so the capture handler runs before xterm's keys.
	script := `<script src="` + terminalPastePath + `"></script><script src="` + webTranslationScriptPath + `"></script><link rel="stylesheet" href="` + webTranslationStylePath + `">`
	html := strings.Replace(string(body), "<head>", "<head>"+script+`<link rel="stylesheet" href="`+herdrStylePath+`"><link rel="stylesheet" href="`+galleryStylePath+`">`, 1)
	r.Body = io.NopCloser(strings.NewReader(html))
	r.ContentLength = int64(len(html))
	r.Header.Set("Content-Length", fmt.Sprint(len(html)))
	r.Header.Del("ETag")
	r.Header.Del("Last-Modified")
	return nil
}

func certificate(dir, host string) (string, string, error) {
	certPath, keyPath := filepath.Join(dir, "server.crt"), filepath.Join(dir, "server.key")
	_, certErr := os.Stat(certPath)
	_, keyErr := os.Stat(keyPath)
	if certErr == nil && keyErr == nil {
		pair, err := tls.LoadX509KeyPair(certPath, keyPath)
		if err != nil {
			return "", "", err
		}
		cert, err := x509.ParseCertificate(pair.Certificate[0])
		if err != nil {
			return "", "", err
		}
		if err := cert.VerifyHostname(host); err != nil {
			return "", "", err
		}
		if time.Now().After(cert.NotAfter) {
			return "", "", fmt.Errorf("LAN certificate expired; renew files in %s", dir)
		}
		return certPath, keyPath, nil
	}
	if !os.IsNotExist(certErr) || !os.IsNotExist(keyErr) {
		return "", "", fmt.Errorf("incomplete or inaccessible LAN certificate in %s", dir)
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return "", "", err
	}
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return "", "", err
	}
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 128))
	if err != nil {
		return "", "", err
	}
	template := &x509.Certificate{
		SerialNumber: serial,
		Subject:      pkix.Name{CommonName: "thor Cage LAN"},
		NotBefore:    time.Now().Add(-5 * time.Minute),
		NotAfter:     time.Now().AddDate(1, 0, 0),
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		IPAddresses:  []net.IP{net.ParseIP(host)},
	}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		return "", "", err
	}
	encodedKey, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return "", "", err
	}
	if err := os.WriteFile(keyPath, pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: encodedKey}), 0600); err != nil {
		return "", "", err
	}
	if err := os.WriteFile(certPath, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0644); err != nil {
		return "", "", err
	}
	return certPath, keyPath, nil
}

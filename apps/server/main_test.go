package main

import (
	"io/fs"
	"testing"
	"time"
)

// fakeFileInfo is a minimal fs.FileInfo whose Mode() we control, so we can test
// the stdin-shape decision without needing a real pipe/tty/device.
type fakeFileInfo struct{ mode fs.FileMode }

func (f fakeFileInfo) Name() string       { return "stdin" }
func (f fakeFileInfo) Size() int64        { return 0 }
func (f fakeFileInfo) Mode() fs.FileMode  { return f.mode }
func (f fakeFileInfo) ModTime() time.Time { return time.Time{} }
func (f fakeFileInfo) IsDir() bool        { return false }
func (f fakeFileInfo) Sys() any           { return nil }

// isPipe gates the parent-death reaper: true only as a Tauri sidecar (stdin is a
// pipe), false for the self-host binary (stdin is /dev/null, a tty, or a file).
// This guards the regression where the self-host server exited immediately under
// systemd/docker because stdin=/dev/null read EOF.
func TestIsPipe(t *testing.T) {
	cases := []struct {
		name string
		mode fs.FileMode
		want bool
	}{
		{"anonymous/named pipe (Tauri sidecar)", fs.ModeNamedPipe, true},
		{"char device — /dev/null or tty (systemd/docker/interactive)", fs.ModeDevice | fs.ModeCharDevice, false},
		{"regular file (stdin redirected from a file)", 0, false},
		{"socket", fs.ModeSocket, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := isPipe(fakeFileInfo{mode: tc.mode}); got != tc.want {
				t.Fatalf("isPipe(%v) = %v, want %v", tc.mode, got, tc.want)
			}
		})
	}
}

func TestIsPipeNilInfo(t *testing.T) {
	if isPipe(nil) {
		t.Fatal("isPipe(nil) = true, want false")
	}
}

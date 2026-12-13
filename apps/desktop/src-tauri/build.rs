fn main() {
    // Register the app's own commands with the ACL so they can be granted to
    // specific capabilities. This is required to expose an app command to a
    // REMOTE (served) origin: without a generated `allow-<cmd>` permission the
    // ACL denies it ("not allowed. Plugin not found"). Local windows still get
    // app commands by default; this just makes them grantable.
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&["native_ping"]),
        ),
    )
    .expect("failed to run tauri-build");
}

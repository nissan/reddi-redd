# Vendored packages

`redditech-reddi-ui-0.1.0.tgz` is `@redditech/reddi-ui` packed from nissan/reddi-ui (private), branch `claude/project-thread-04l4i6`, commit `d092a37`, with `npm run pack:vendor`. It is vendored so Vercel builds without registry access until Nissan publishes the package under `@redditech`; then `package.json` switches to the published version and this folder goes.

To update: pack a new build in reddi-ui, copy it here, then `npm uninstall @redditech/reddi-ui && npm install ./vendor/redditech-reddi-ui-<version>.tgz` so the lockfile's integrity matches the new bytes (a plain reinstall can keep the old hash). Prefer bumping the package version for each vendored change.

# Pending release notes

Add one file per pull request that players would notice, named after the change, such as `kontula-bridge.md`. Write one plain sentence per line, for players:

```
Kontula’s four entrances now join the shopping centre and the cycle bridge.
```

`npm run release -- minor` folds these files into the in-game history and `CHANGELOG.md`, then deletes them. Skip the file for refactors, tests, docs and tooling.

A change to the compiler shows only when a new city is published. Put its note in `next-map/`, which the release script does not read. Move those notes up here in the pull request that switches to the new city.

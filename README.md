# CMessy

A small, self-hosted content tracker for creators. Define the kinds of things you make, such as blog posts, people and events, then keep track of where each one has been released and in which language.

**Status: design stage.** There is nothing to run yet. The full design is in [SPEC.md](SPEC.md).

## What it will do

- Let you create your own content types, starting from templates or your existing Markdown files
- Show every entry as a grid of languages against channels, so you can see what has been sent and what hasn't
- Import and export everything as Markdown
- Connect to other tools through a read/write API and webhooks
- Keep several brands in one install, with sign-in and roles for each
- Run as a single Docker container, using SQLite or your own PostgreSQL database
- Carry your branding instead of ours

## License

[MIT](LICENSE)

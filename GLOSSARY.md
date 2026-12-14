# TypeScript CLI Template

A public starting point for command-line tools written in TypeScript. This repo is the CLI Template; each new tool is a CLI App generated from it. Its tooling is copied from the web Template.

## Language

**CLI Template**:
This repository: the starting point that CLI Apps are generated from.
_Avoid_: Boilerplate, starter, scaffold

**CLI App**:
A repository generated from the CLI Template: one command-line tool, independent of both templates once generated.
_Avoid_: Project, service, instance

**web Template**:
`typescript-app-template`, the template for web apps, whose tooling the CLI Template copies.

<!-- template-only:start -->

**Shared file**:
A file copied unchanged from the web Template and listed in the manifest. It is changed in the web Template first and never edited here.
_Avoid_: Synced file, common file, vendored file
<!-- template-only:end -->

**Command**:
One invocable unit of a CLI App: a name, its arguments and flags, and what it does. A Command may group other Commands as subcommands.
_Avoid_: Verb

**Example feature**:
The small demo inside the CLI Template that proves the stack works end to end and that every CLI App removes.
_Avoid_: Sample app, demo feature

**Slug**:
The Example feature's domain object: a piece of text reduced to lowercase ASCII letters and digits, in runs joined by single hyphens ("Hello, World!" gives `hello-world`).
_Avoid_: Permalink

**Integration checkout**:
The main clone of a repository, kept on `main`, where finished work is integrated; feature work happens in worktrees instead.
_Avoid_: Main worktree, primary checkout

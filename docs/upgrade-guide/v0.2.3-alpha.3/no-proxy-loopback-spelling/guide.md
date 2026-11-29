---
kind: upgrade-guide
description: "The NO_PROXY value published to spawned children no longer carries the bracketed IPv6 entry [::1], which strict readers such as Python httpx cannot parse."
---

# The published bypass list drops the bracketed IPv6 entry

English | [中文](guide.zh.md)

## Change

In 0.2.3-alpha.3, the harness published the resolved bypass list to every process it spawns as `NO_PROXY=localhost,127.0.0.1,::1,[::1]`. The bracketed entry matched no host in curl or urllib3, and Python httpx parses it as host `:` port `1]`, so a child that uses httpx failed while constructing its client. The published list now carries the bare `::1` alone: `NO_PROXY=localhost,127.0.0.1,::1`.

Affected: every process the harness spawns — a child Node program, an MCP server, a subagent CLI — that reads `NO_PROXY` from its environment. The harness's own routing is unchanged, because it bypasses loopback by host rather than by list entry. A `NO_PROXY` the user exported keeps its own entries, including a bracketed `[::1]`; only the injected entry changed.

One reading changes with it. Node's environment-proxy support compares the request hostname literally, and a URL keeps the brackets around an IPv6 literal, so only the bracketed entry exempts that target: a Node child that requests `http://[::1]:…/` now routes that request through the proxy. Requests to `localhost` and `127.0.0.1` still bypass in every reader.

## Migration

No action is required for the httpx failure: a child that could not read the bracketed entry now starts.

1. To keep an IPv6 loopback request direct in a Node child, export `NO_PROXY` with the bracketed entry, for example `export NO_PROXY='[::1],internal.example.com'`; the harness keeps the entries a user wrote and adds its own beside them. A Python child reading the same list fails on that entry again, so export it only where the child that needs it is the one that reads the list.
2. Confirm the value a child receives by running a command that prints the variable, such as `printenv NO_PROXY`, and check that the list ends with the bare `::1`.

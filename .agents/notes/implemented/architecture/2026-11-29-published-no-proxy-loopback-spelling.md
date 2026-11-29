# Agent Note: The published bypass list carries the bare IPv6 loopback

Status: implemented

English | [中文](2026-11-29-published-no-proxy-loopback-spelling.zh.md)

## Problem

The [outbound proxy policy](2026-08-27-outbound-proxy-policy.md) publishes the resolved bypass list to every spawned child as `NO_PROXY=localhost,127.0.0.1,::1,[::1]`. One of those entries breaks a child that reads the list with its own rules.

Python httpx parses `[::1]` as host `:` and port `1]`, so `httpx.Client()` raises `InvalidURL: Invalid port: ':1]'` while it builds the client, and the child never starts. curl and urllib3 match only the bare `::1`, so the bracketed entry exempts no host in them. The bracketed spelling was published for undici's own matcher, which reads a bare `::1` as host `:` port `1` and never exempts it — but the published list is read by children, not by undici: this package installs its own dispatcher and routes by host through `proxyForUrl`. Node's environment-proxy support does read the list, and it needs the bracketed spelling, so the two requirements pull in opposite directions.

## Decision

The published list carries the bare `::1` alone: `localhost,127.0.0.1,::1`. That is the spelling the readers of the list match, and the only one a strict reader can parse. A bracketed entry the user wrote is kept, and this package's matcher accepts either spelling, so a user's own `[::1]` still exempts the host.

Node is the one reader that needs the bracketed form: it compares the request hostname literally, and a URL keeps the brackets around an IPv6 literal, so only `[::1]` exempts that target. Measured on Node 24.22.3, a child that fetched `http://[::1]:…/` reached the proxy with the bare entry and connected directly with the bracketed one. One published string cannot satisfy both readers, and the bracketed entry is the one that stops a child from starting at all, so the bare entry is published and a user who needs the Node path exports `NO_PROXY` with `[::1]`.

## Alternatives considered

Publishing both spellings is what the earlier decision did, and it is what breaks httpx: the bracketed entry reads as a host and a malformed port, so a strict reader fails while constructing its client rather than at request time. Publishing only `[::1]` exempts no host in curl or urllib3 and leaves the IPv6 loopback uncovered for them. Dropping the IPv6 entry leaves a tool that matches its own list entries uncovered for `::1`. Giving Node children the bracketed spelling and the other children the bare one was rejected because the harness cannot know what a child runs, and the choice travels: a Node child that spawns a Python MCP server hands the bracketed entry to a reader that crashes on it. Asserting the child's routing in a test was rejected as a test of Node's implementation: the guarantee this decision needs is about the contents of the list, while Node's matching of a bracketed hostname is an implementation detail of the runtime.

## Consequences

A child that constructs an httpx client now starts. A tool that exempted `::1` by reading a bracketed entry from the harness now relies on its own reader matching the bare spelling; curl and urllib3 do. A Node child that requests an IPv6 loopback literal now routes that request through the proxy, because Node's matcher needs the bracketed spelling this list no longer carries; a user who needs that path direct exports `NO_PROXY` with `[::1]`, and the harness keeps that entry. The harness's own routing is unchanged, because it bypasses loopback by host rather than by list entry. A user's own `NO_PROXY` entries are preserved as written, bracketed or not.

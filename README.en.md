# SiriLLM security review and experimental Magpie text adapter

The separate [text-only Magpie experiment](magpie-hako/README.md) is for an owner-controlled device and gateway. Mock-tested only; no live iOS/Hako verification, and HTTPS decryption at the proxy still carries risk. The offline review branch boundaries below remain unchanged.

# SiriLLM offline security review branch

Upstream baseline: SirilLM/siri-llm 1.7.0, commit a4e7673438c1e3d085c6305bd7bf123e621667e5.
This is **not a deployable Siri interception module**. The supported offline test entry and proxy I/O adapter disable live network and device storage. Original release entry points and manifests are disabled or removed; upstream browser helpers remain only for static review, do not use them individually as a secure runtime. Run `npm test` for the dependency-free offline security regressions; the upstream functional suite is only retained for reference. See [SECURITY.md](SECURITY.md).

The only importable file is [Magpie-NAS-Direct.sgmodule](Magpie-NAS-Direct.sgmodule), a static DIRECT rule for the user’s own NAS hostname or IPv4. It contains no MITM, JavaScript, remote resources or Siri request rewriting. Use the explicit named Siri Shortcut and your own trusted HTTPS gateway, with a narrowly scoped credential outside the file and repository. Device compatibility has not been verified; this does not replace native Siri.

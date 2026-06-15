---
name: orval-generated query hooks require queryKey
description: Quirk of the generated React Query client in this monorepo when passing query options
---

When calling a generated `useGetXxx` query hook from `@workspace/api-client-react`
and you pass a `query` options object (e.g. `refetchOnWindowFocus`, `retry`), the
options type is the full `UseQueryOptions`, which makes `queryKey` **required**.

**Why:** the orval config generates `options?: { query?: UseQueryOptions<...> }`
(not a `Partial`), so TS errors with "Property 'queryKey' is missing" if you omit it.

**How to apply:** include the matching key getter, e.g.
`useGetRevisionQueue({ query: { queryKey: getGetRevisionQueueQueryKey(), refetchOnWindowFocus: false } })`.
Calling the hook with no args at all (`useGetXxx()`) is fine — the issue only
appears once you pass a `query` object.

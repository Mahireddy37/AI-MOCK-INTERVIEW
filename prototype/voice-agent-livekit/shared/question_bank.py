"""
Curated question bank — DPR §15.1/§15.2/§15.4, Batch 5 of the 2026-09-24
gap-closure plan. Closes the gap stage_machine.py's own module docstring has
flagged since the Voice phase: "stack_fundamentals and scenario have NO
curated question bank behind them yet... the Interviewer improvises."

Covers the two stacks PLAN.md §11 recommends first: Java+Spring and MERN.
Every other stack still falls back to today's improvised behavior —
documented at the call site (stage_machine.build_default_stages), not
silently dropped.

Content here is MY OWN DRAFT, same honesty convention as
server/main.py's CONSENT_ITEMS and the consent copy: flagged as needing a
subject-matter reviewer before real use, not shipped as if pre-vetted.
Medium/hard only (no "basic" tier), matching the 2026-09-24 requirements
review that removed it everywhere else in this interview.

Practice/assessment separation (DPR §15.4): SEED_QUESTIONS below seeds the
'assessment' kind only — the bank real production candidates draw from live.
A 'practice' kind bank (self-service review) is a real future addition this
schema already supports (question_banks.kind), just not authored/seeded here
— there's no self-service practice UI in this prototype for it to serve yet.
"""
import logging

import db

logger = logging.getLogger("question_bank")

# Keyword match against a candidate's free-text declared_stack (from resume
# extraction, e.g. "Java, Spring Boot, PostgreSQL" or "MERN stack") — pure
# substring matching, not embeddings (see schema.sql's `embedding` column
# comment for why real semantic retrieval isn't wired up yet). A stack that
# matches neither list falls back to today's improvised behavior.
STACK_ALIASES = {
    "java_spring": ["java", "spring"],
    "mern": ["mern", "mongodb", "express", "react", "node"],
}


def resolve_stack_key(declared_stack: str | None) -> str | None:
    """Pure. Returns None (not a guess) when nothing matches — the caller
    must treat that as "no curated bank for this stack," never silently pick
    one at random."""
    if not declared_stack:
        return None
    lowered = declared_stack.lower()
    for stack_key, aliases in STACK_ALIASES.items():
        if any(alias in lowered for alias in aliases):
            return stack_key
    return None


SEED_QUESTIONS: dict[tuple[str, str], list[dict]] = {
    ("java_spring", "stack_fundamentals"): [
        {"difficulty": "medium", "tags": ["spring", "di"],
         "prompt": "Spring's dependency injection container manages bean lifecycles for you — walk through what "
                    "actually happens between @Component/@Autowired being scanned and a fully-wired bean being "
                    "ready to use.",
         "reference_answer": "Component scanning discovers annotated classes and registers BeanDefinitions; the "
                    "container resolves the dependency graph and instantiates beans (constructor injection "
                    "preferred over field injection for testability); @PostConstruct/InitializingBean hooks run "
                    "after injection; singleton scope is the default so one instance is shared unless scope is "
                    "overridden (e.g. prototype, request)."},
        {"difficulty": "medium", "tags": ["jpa", "transactions"],
         "prompt": "What does @Transactional actually do under the hood, and what's a common way people "
                    "accidentally make it a no-op?",
         "reference_answer": "It wraps the method in an AOP proxy that begins/commits/rolls back a transaction "
                    "around the call. A common no-op: calling a @Transactional method from ANOTHER method on the "
                    "same class (self-invocation bypasses the proxy entirely, since Spring's default proxying is "
                    "proxy-based, not bytecode-weaving)."},
        {"difficulty": "hard", "tags": ["jpa", "performance"],
         "prompt": "You have a Spring Data JPA repository returning a list of Orders, each with a lazily-fetched "
                    "list of LineItems, and you're iterating and touching every LineItem. What's about to go "
                    "wrong, and what are two ways to fix it?",
         "reference_answer": "Classic N+1: one query for Orders, then one additional query PER Order to fetch its "
                    "LineItems. Fixes: a JOIN FETCH in the JPQL/repository query to pull both in one round trip, "
                    "or an @EntityGraph annotation specifying the association to eagerly fetch for that query."},
        {"difficulty": "hard", "tags": ["concurrency", "spring"],
         "prompt": "A @Service bean holds a mutable instance field that gets written to on every request. Why is "
                    "this dangerous by default in Spring, and what would actually fix it?",
         "reference_answer": "Default bean scope is singleton — one shared instance across all concurrent "
                    "requests/threads, so a mutable field is a race condition, not per-request state. Fixes: make "
                    "the field local to the method (no shared state), use a thread-safe/atomic type if state must "
                    "be shared, or change the bean's scope to 'request' if the state is genuinely per-request."},
    ],
    ("java_spring", "scenario"): [
        {"difficulty": "medium", "tags": ["scenario", "caching"],
         "prompt": "Your Spring Boot service's read endpoint is getting hammered and the DB is the bottleneck. "
                    "Walk through adding a cache layer — what would you cache, where would it live, and what's "
                    "the failure mode if the cache goes down?",
         "reference_answer": "Cache the read result keyed by request params (e.g. Spring Cache abstraction over "
                    "Redis for a shared cache across instances, vs. Caffeine for a local one). Failure mode "
                    "should be graceful degradation — a cache-down should fall through to the DB, not 500; needs "
                    "a sane TTL and an invalidation story for writes that changed the cached data."},
        {"difficulty": "hard", "tags": ["scenario", "distributed"],
         "prompt": "Two instances of your Spring service both process the same idempotency key at nearly the "
                    "same moment (a retried client request). What goes wrong without protection, and how would "
                    "you actually prevent a double-charge/double-write?",
         "reference_answer": "A race: both instances see 'not processed yet' and both proceed, causing a "
                    "duplicate write/charge. Prevention: a DB-level unique constraint on the idempotency key (so "
                    "the second insert fails atomically) or a distributed lock (e.g. Redis SETNX) around the "
                    "check-then-act — the constraint approach is generally more robust since it doesn't depend on "
                    "lock expiry timing."},
    ],
    ("mern", "stack_fundamentals"): [
        {"difficulty": "medium", "tags": ["react", "hooks"],
         "prompt": "Explain why a useEffect with an empty dependency array only runs once, and what actually "
                    "happens if you forget to include a variable the effect closes over in that array.",
         "reference_answer": "An empty array means React compares against nothing changing, so the effect only "
                    "fires after the initial render. Omitting a used variable causes a stale-closure bug: the "
                    "effect keeps referencing the value from the render it was created in, not the latest one — "
                    "the eslint-plugin-react-hooks exhaustive-deps rule exists specifically to catch this."},
        {"difficulty": "medium", "tags": ["node", "async"],
         "prompt": "In an Express route handler, you call an async function but forget to await it or catch its "
                    "rejection. What actually happens to that error, and how does it differ across Express "
                    "versions?",
         "reference_answer": "In Express 4, an unhandled rejection inside a route handler does NOT get routed to "
                    "Express's error middleware automatically — it becomes an unhandled promise rejection "
                    "(process-level warning/crash depending on Node config), leaving the request hanging. "
                    "Express 5 fixes this for handlers that return a rejected promise. The safe pattern "
                    "either way: wrap async handlers (or use a helper) so rejections reach next(err)."},
        {"difficulty": "hard", "tags": ["mongodb", "schema"],
         "prompt": "You're modeling a one-to-many relationship in MongoDB (a blog post with many comments). When "
                    "would you embed the comments in the post document versus reference them from a separate "
                    "collection, and what breaks if you choose wrong at scale?",
         "reference_answer": "Embed when the child data is small, bounded, and almost always read together with "
                    "the parent (fast, one read). Reference when the child collection is unbounded/large or "
                    "queried independently (a post with thousands of comments embedded risks hitting the 16MB "
                    "document size limit and makes every post read heavier than needed); referencing trades that "
                    "for extra round trips."},
        {"difficulty": "hard", "tags": ["react", "performance"],
         "prompt": "A React list of a few thousand rows re-renders every item on every keystroke in an unrelated "
                    "search box elsewhere on the page. Walk through why, and two different fixes.",
         "reference_answer": "Likely cause: the list and the search box share a common re-rendering parent/state, "
                    "so every keystroke re-renders the whole subtree, including the list, even though the list's "
                    "own props didn't change. Fixes: memoize the list component (React.memo) so it skips "
                    "re-rendering when props are referentially equal, and/or lift the search state down into a "
                    "sibling component so its re-renders don't propagate to the list at all."},
    ],
    ("mern", "scenario"): [
        {"difficulty": "medium", "tags": ["scenario", "express"],
         "prompt": "Your Express API needs to support file uploads from the frontend. Walk through the request "
                    "flow end to end, and one thing that goes wrong if you don't validate file type/size "
                    "server-side.",
         "reference_answer": "multipart/form-data request -> a middleware (e.g. multer) parses the file(s) into "
                    "memory/disk/a stream -> the handler validates and stores it (local disk or object storage) "
                    "-> a reference is saved to the DB. Without server-side validation, a client-side-only check "
                    "is trivially bypassed (e.g. via curl), letting an oversized file exhaust disk/memory or a "
                    "disguised executable get stored and later served."},
        {"difficulty": "hard", "tags": ["scenario", "state"],
         "prompt": "Your MERN app's frontend needs the same piece of server data (e.g. current user) in a dozen "
                    "components spread across the tree. Compare prop drilling, Context, and a state library for "
                    "this specific case, and what would push you toward one over the others.",
         "reference_answer": "Prop drilling works but becomes unmanageable at a dozen scattered consumers. "
                    "Context solves the plumbing but re-renders every consumer on any value change unless split "
                    "carefully. A dedicated state library (Redux/Zustand/React Query for server state "
                    "specifically) adds selector-based subscriptions so a component only re-renders when the "
                    "slice it reads changes — worth the dependency once the update frequency or consumer count "
                    "makes Context's blunt re-render behavior a real performance problem, not before."},
    ],
}


async def seed_question_banks() -> dict[str, int]:
    """Idempotent (db.upsert_question_bank deletes+re-inserts each bank's
    questions) — safe to run every deploy, same convention as db.init_schema.
    Not called automatically anywhere; run explicitly (`python -m
    question_bank` or from a setup script) when seeding/updating content."""
    counts = {}
    for (stack_key, stage), questions in SEED_QUESTIONS.items():
        await db.upsert_question_bank(stack_key, stage, "assessment", questions)
        counts[f"{stack_key}/{stage}"] = len(questions)
    logger.info("Seeded question banks: %s", counts)
    return counts


async def get_questions_for_stage(declared_stack: str | None, stage: str) -> list[dict]:
    """The one call site stage_machine/agent.py needs: resolve the stack,
    then fetch its 'assessment' bank for this stage. Returns [] whenever
    there's no curated bank to draw from (unresolved stack, or a stack with
    no seeded content) — never raises, since the caller's whole point is to
    have a documented, working fallback for exactly this case."""
    stack_key = resolve_stack_key(declared_stack)
    if stack_key is None:
        return []
    try:
        return await db.get_bank_questions(stack_key, stage, kind="assessment")
    except Exception:
        logger.warning("Question bank lookup failed for stack_key=%s stage=%s — falling back to improvised", stack_key, stage, exc_info=True)
        return []


if __name__ == "__main__":
    import asyncio
    logging.basicConfig(level=logging.INFO)
    asyncio.run(seed_question_banks())

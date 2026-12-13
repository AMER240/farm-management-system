# Release checklist (BE-09)

How the backend moves from feature branches to `main`. Nothing is merged without review
(CODEOWNERS requires AMER240).

## 1. Merge order into `develop`

The backend PRs were stacked and merged bottom-up into `develop` after review:
#19 (BE-05..BE-08) → #20 (BE-01) → #21 (BE-02) → #28 (BE-03) → #29 (BE-04). PR #30 (BE-09) targets
`develop` directly. Each PR needs a green **Backend CI** run and AMER240's review before merging.

## 2. Verify `develop` from a clean clone

CI does all of this on every PR; repeat it once by hand before the release.

```bash
git clone https://github.com/AMER240/farm-management-system.git && cd farm-management-system
git switch develop && cd backend
cp .env.example .env            # set JWT_SECRET and SEED_DEMO_PASSWORD
docker compose down -v          # start from an empty database
docker compose up -d --wait db
npm ci && npm run prisma:generate
npm run prisma:deploy           # all migrations on an empty database
npm run prisma:seed && npm run prisma:seed   # seed is idempotent
npm run lint && npm run build && npm test -- --runInBand
docker compose exec -T db createdb -U farm farm_management_test
farm_test_url='postgresql://farm:farm@127.0.0.1:5432/farm_management_test?schema=public'
DATABASE_URL="$farm_test_url" npm run prisma:deploy
TEST_DATABASE_URL="$farm_test_url" npm run test:int
npm run start:dev
```

Manual smoke test in Swagger (`/docs`, use **Authorize** with the login token):

- [ ] Log in as admin, manager and worker (`*@farm.local`); a wrong password gives 401
- [ ] Worker cannot create an animal (403) and only sees their own tasks
- [ ] Add a health record and a milk record to `TR-0001`; dashboard production total grows
- [ ] Mark an animal SOLD; a new production record gives 409
- [ ] Harvest an active planting; `/reports/harvest` shows it
- [ ] An OUT movement larger than the stock gives 409 and the balance is unchanged
- [ ] No response contains `passwordHash`
- [ ] Frontend runs against this API with `CORS_ORIGIN` set to its origin

## 3. Release `develop` → `main`

1. Open a PR from `develop` to `main` titled `release: vX.Y.Z`, listing the merged PRs.
2. Wait for **Backend CI** and a review from AMER240.
3. Merge, then tag: `git tag vX.Y.Z && git push origin vX.Y.Z`.

## Known risks

| Risk | Details | Decision |
|---|---|---|
| `npm audit` reports 4 high-severity package findings from 2 advisories | `deepmerge-ts` < 8.0.0 ([GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx), stack exhaustion on recursive merges) and `effect` ≤ 3.22.0 ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw), ReDoS in `Schema.TemplateLiteral`), pulled in through `@prisma/config` by the Prisma 6 CLI (`prisma`). The locked versions are `deepmerge-ts@7.1.5` and `effect@3.21.0`. The other two findings are inherited by `@prisma/config` and `prisma`. Restrict CLI configuration and schema inputs to trusted sources | Deferred. The current npm audit recommends Prisma 7, a major upgrade (new config file, client generator and driver adapter changes) that touches every module and needs its own PR and full regression run. Re-check `npm audit` before each release |
| Login rate limit behind a proxy | The limit is per client IP. With the default `TRUST_PROXY=false` it is only reliable when clients connect directly; behind a reverse proxy all clients share one bucket until `TRUST_PROXY` names that proxy | Set `TRUST_PROXY` for any deployment behind a proxy (see backend README, Security) |
| In-memory rate-limit store | Counters live in the API process; they reset on restart and are not shared between instances | Fine for the single-instance course deployment |

## Secrets

- Never commit `.env`. `.gitignore` excludes it; `.env.example` holds only placeholders.
- CI uses throwaway values defined in `.github/workflows/backend-ci.yml`.
- For a deployed demo, use a new random `JWT_SECRET` (`node -p 'require("node:crypto").randomBytes(32).toString("hex")'`)
  and a demo password that is not used anywhere else.

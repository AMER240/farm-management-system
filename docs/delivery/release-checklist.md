# Release checklist (BE-09)

How the backend moves from feature branches to `main`. Nothing is merged without review
(CODEOWNERS requires AMER240).

## 1. Merge order into `develop`

The backend PRs are stacked; merge them bottom-up, each after review and a green **Backend CI** run.
After each merge, GitHub retargets the next PR to `develop`.

| Order | PR | Branch | Issue |
|---|---|---|---|
| 1 | #19 | `feature/backend-be05-be08` | BE-05..BE-08 crops, inventory, tasks, reports |
| 2 | #20 | `feature/backend-be01-foundation` | BE-01 foundation |
| 3 | #21 | `feature/backend-be02-auth-users` | BE-02 auth, users, RBAC |
| 4 | #28 | `feature/backend-be03-animals-health` | BE-03 animals and health |
| 5 | #29 | `feature/backend-be04-animal-production` | BE-04 production |
| 6 | BE-09 PR | `claude/project-thread-iot5ne` | BE-09 integration, security, delivery |

Use **merge commits or rebase-merge** for the stack (not squash), or rebase each next branch on
`develop` after a squash, so later PRs do not show earlier commits again.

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

## Secrets

- Never commit `.env`. `.gitignore` excludes it; `.env.example` holds only placeholders.
- CI uses throwaway values defined in `.github/workflows/backend-ci.yml`.
- For a deployed demo, use a new random `JWT_SECRET` (`node -p 'require("node:crypto").randomBytes(32).toString("hex")'`)
  and a demo password that is not used anywhere else.

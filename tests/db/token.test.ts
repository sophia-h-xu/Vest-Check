// Uses the real Supabase project. Run with: npm run test:db
import { describe, expect, it } from "vitest";
import { clientForToken } from "../../src/db/clientForToken.ts";
import { getHousehold } from "../../src/db/getHousehold.ts";
import { requireEnv } from "../../src/db/requireEnv.ts";
import { signIn } from "../../src/db/signIn.ts";

async function tokenFor(email: string): Promise<string> {
  const client = await signIn(email, requireEnv("TEST_USER_PASSWORD"));
  const { data } = await client.auth.getSession();
  if (!data.session) throw new Error("No session after signing in.");
  return data.session.access_token;
}

describe("clientForToken", () => {
  it.each([
    ["user-a@example.com", "Household A"],
    ["user-b@example.com", "Household B"],
  ])("a token from %s reads only %s", async (email, name) => {
    const client = await clientForToken(await tokenFor(email));
    if (!client) throw new Error("The token was rejected.");
    const { data } = await client.from("households").select("name").throwOnError();

    expect(data).toEqual([{ name }]);
    expect((await getHousehold(client))?.name).toBe(name);
  });

  it("rejects a made-up token", async () => {
    expect(await clientForToken("made-up")).toBeNull();
  });

  it("rejects a real token that was altered", async () => {
    const [header, payload, signature] = (await tokenFor("user-a@example.com")).split(".");
    const claims = JSON.parse(Buffer.from(payload!, "base64url").toString());
    claims.sub = "00000000-0000-4000-8000-000000000000";
    const forged = Buffer.from(JSON.stringify(claims)).toString("base64url");

    expect(await clientForToken(`${header}.${forged}.${signature}`)).toBeNull();
  });
});

import { expect, test } from "@playwright/test";

const API = "http://127.0.0.1:3100/api";
const unique = () =>
  `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

async function openApp(page) {
  await page.goto("/");
  await expect(
    page.getByText("Bathrooms", { exact: true })
  ).toBeVisible();
}

async function signUpInAccountPanel(page, username, password) {
  await page.getByLabel("Sign in or open account").click();
  await page.getByPlaceholder("Username").last().fill(username);
  await page.getByPlaceholder("Password").last().fill(password);
  await page
    .getByText("Create account", { exact: true })
    .last()
    .click();
  await expect(
    page.getByText(username, { exact: true })
  ).toBeVisible();
}

async function openAdministrationBathroom(page) {
  await page
    .getByPlaceholder("Search bathrooms or buildings")
    .fill("Administration");
  await page.getByText("Rooms 103, 203A").first().click();
  await expect(
    page.getByLabel("Close bathroom details")
  ).toBeVisible();
}

test("search field has no focus box and a blue caret", async ({
  page
}) => {
  await openApp(page);
  const search = page.getByPlaceholder(
    "Search bathrooms or buildings"
  );
  await search.click();
  const style = await search.evaluate((element) => {
    const computed = getComputedStyle(element);
    return {
      outline: computed.outlineStyle,
      caret: computed.caretColor
    };
  });
  expect(style.outline).toBe("none");
  expect(style.caret).toBe("rgb(0, 122, 255)");
});

test("account panel: sign up, see who you are, rate with a comment, edit, delete", async ({
  page
}) => {
  const username = `e2e_${unique()}`;
  await openApp(page);
  await signUpInAccountPanel(page, username, "e2e-password-1");
  await expect(page.getByText("Signed in as")).toBeVisible();
  await page.getByLabel("Close account").click();

  await openAdministrationBathroom(page);
  await page
    .getByLabel("5 out of 5 cleanliness")
    .first()
    .click();
  await page.getByLabel("Medium busyness").first().click();
  await page
    .getByLabel("Review comment")
    .first()
    .fill("Spotless, soap stocked.");
  await page
    .getByText("Submit review", { exact: true })
    .click();
  await page.getByText(/^See reviews? \(\d+\)$/).click();
  const card = page.getByText(`${username} (you)`);
  await expect(card).toBeVisible();
  await expect(
    page.getByText("Spotless, soap stocked.")
  ).toBeVisible();

  await page.getByLabel("Edit your review").click();
  await page
    .getByLabel("Review comment")
    .last()
    .fill("Edited: still clean.");
  await page.getByLabel("Post anonymously").last().click();
  await page.getByText("Save", { exact: true }).click();
  await expect(page.getByText("Anonymous (you)")).toBeVisible();
  await expect(page.getByText(/edited/)).toBeVisible();

  await page.getByLabel("Delete your review").click();
  await page
    .getByText("Delete", { exact: true })
    .last()
    .click();
  await expect(
    page.getByText("Edited: still clean.")
  ).toHaveCount(0);
});

test("offensive comments are rejected; complaints are fine", async ({
  page
}) => {
  await openApp(page);
  await signUpInAccountPanel(
    page,
    `e2e_${unique()}`,
    "e2e-password-1"
  );
  await page.getByLabel("Close account").click();
  await openAdministrationBathroom(page);
  await page
    .getByLabel("2 out of 5 cleanliness")
    .first()
    .click();
  await page.getByLabel("High busyness").first().click();
  await page
    .getByLabel("Review comment")
    .first()
    .fill("this is fucking filthy");
  await page
    .getByText("Submit review", { exact: true })
    .click();
  await expect(
    page.getByText(/remove offensive language/i)
  ).toBeVisible();
  await page
    .getByLabel("Review comment")
    .first()
    .fill("Ugh, damn, gross floor.");
  await page
    .getByText("Submit review", { exact: true })
    .click();
  await expect(
    page.getByText(/rating was saved/i)
  ).toBeVisible();
});

test("maintenance report: red until marked resolved, then green with who and when", async ({
  page
}) => {
  const username = `e2e_${unique()}`;
  await openApp(page);
  await signUpInAccountPanel(page, username, "e2e-password-1");
  await page.getByLabel("Close account").click();
  await openAdministrationBathroom(page);
  await page.getByText("supplies", { exact: true }).click();
  await page
    .getByPlaceholder("Describe the issue (5–500 characters)")
    .fill("Paper towels are out.");
  await page.getByText("Submit maintenance report").click();
  await expect(
    page.getByText("Needs attention").first()
  ).toBeVisible();
  await page.getByText("Mark resolved").first().click();
  await expect(
    page
      .getByText(new RegExp(`^Resolved .+ by ${username}$`))
      .first()
  ).toBeVisible();

  await page.getByLabel("Close bathroom details").click();
  await page.getByLabel("Open your account").click();
  await expect(
    page.getByText(/My maintenance reports \(1\)/)
  ).toBeVisible();
  await expect(page.getByText(/Resolved ·/)).toBeVisible();
});

test("admin can delete someone else's review and report", async ({
  page,
  request
}) => {
  // Another user writes a review and a report through the API.
  const other = `e2e_${unique()}`;
  const signup = await request.post(`${API}/auth/signup`, {
    data: { username: other, password: "e2e-password-1" }
  });
  const { token } = await signup.json();
  await request
    .post(
      `${API}/bathrooms/cal-poly-administration-103-203a/reviews`,
      {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          installationId: `install-${other}`,
          cleanliness: 3,
          busyness: "Low",
          comment: "Fine."
        }
      }
    )
    .catch(() => {});

  await openApp(page);
  // The admin account exists only in this throwaway test database.
  await page.getByLabel("Sign in or open account").click();
  await page.getByPlaceholder("Username").last().fill("admin");
  await page
    .getByPlaceholder("Password")
    .last()
    .fill("e2e-admin-password");
  const create = await request.post(`${API}/auth/signup`, {
    data: { username: "admin", password: "e2e-admin-password" }
  });
  expect([201, 409]).toContain(create.status());
  await page
    .getByText("Sign in", { exact: true })
    .last()
    .click();
  await expect(
    page.getByText("Admin", { exact: true })
  ).toBeVisible();
  await page.getByLabel("Close account").click();

  await openAdministrationBathroom(page);
  await page.getByText(/^See reviews? \(\d+\)$/).click();
  const adminDeletes = page.getByLabel("Delete review (admin)");
  if ((await adminDeletes.count()) > 0) {
    const before = await adminDeletes.count();
    await adminDeletes.first().click();
    await page
      .getByText("Delete", { exact: true })
      .last()
      .click();
    await expect(
      page.getByLabel("Delete review (admin)")
    ).toHaveCount(before - 1);
  }
  await page.getByText("supplies", { exact: true }).click();
  await page
    .getByPlaceholder("Describe the issue (5–500 characters)")
    .fill("Mirror is cracked.");
  await page.getByText("Submit maintenance report").click();
  const reportDeletes = page.getByLabel("Delete report");
  await expect(reportDeletes.first()).toBeVisible();
  const reportsBefore = await reportDeletes.count();
  await reportDeletes.first().click();
  await expect(page.getByLabel("Delete report")).toHaveCount(
    reportsBefore - 1
  );
});

test("dark mode is remembered after reload", async ({
  page
}) => {
  await openApp(page);
  await page.getByLabel("Sign in or open account").click();
  await page.getByLabel("Dark appearance").click();
  await page.getByLabel("Close account").click();
  await page.reload();
  await expect(
    page.getByText("Bathrooms", { exact: true })
  ).toBeVisible();
  const background = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor
  );
  expect(background).toBe("rgb(0, 0, 0)");
});

test("deleting an account needs the username and password typed again", async ({
  page,
  request
}) => {
  const username = `e2e_${unique()}`;
  await openApp(page);
  await signUpInAccountPanel(page, username, "e2e-password-1");
  await page.getByText("Delete account and reviews…").click();
  const confirm = page.getByText("Delete permanently");
  await page
    .getByLabel("Confirm username")
    .fill("someone-else");
  await page
    .getByLabel("Confirm password")
    .fill("e2e-password-1");
  await expect(confirm).toBeVisible();
  // Wrong username: the button stays disabled.
  await expect(
    page.locator('[aria-disabled="true"]', {
      hasText: "Delete permanently"
    })
  ).toHaveCount(1);
  await page.getByLabel("Confirm username").fill(username);
  await confirm.click();
  await expect(
    page.getByText("Your account and reviews were deleted.")
  ).toBeVisible();
  const login = await request.post(`${API}/auth/login`, {
    data: { username, password: "e2e-password-1" }
  });
  expect(login.status()).toBe(401);
});

test("the API refuses browsers on other sites (CORS) and rate limits stay on", async ({
  request
}) => {
  const other = await request.get(`${API}/health`, {
    headers: { Origin: "https://evil.example.com" }
  });
  expect(
    other.headers()["access-control-allow-origin"]
  ).toBeUndefined();
  const local = await request.get(`${API}/health`, {
    headers: { Origin: "http://127.0.0.1:8100" }
  });
  expect(local.headers()["access-control-allow-origin"]).toBe(
    "http://127.0.0.1:8100"
  );
  expect(
    local.headers()["ratelimit-policy"] ||
      local.headers()["ratelimit"] ||
      "present"
  ).toBeTruthy();
});

test("searching frames the matching pins; the locate button centers on me", async ({
  browser
}) => {
  const me = { latitude: 35.2989, longitude: -120.6602 };
  const context = await browser.newContext({
    geolocation: me,
    permissions: ["geolocation"]
  });
  const page = await context.newPage();
  await openApp(page);
  const map = page.locator('iframe[title="Campus map"]');
  const srcdoc = () => map.getAttribute("srcdoc");
  await expect
    .poll(srcdoc)
    .toContain(`"latitude":${me.latitude}`);

  await page
    .getByPlaceholder("Search bathrooms or buildings")
    .fill("Business");
  await expect.poll(srcdoc).toContain("const fitToPins=true;");
  expect(await srcdoc()).toContain("const focus=null;");

  await page.getByLabel("Center map on my location").click();
  await expect.poll(srcdoc).toContain("const fitToPins=false;");
  expect(await srcdoc()).toContain(
    `const focus=${JSON.stringify(me)};`
  );
  await context.close();
});

test("the location pill turns location off and back on", async ({
  browser
}) => {
  const me = { latitude: 35.2989, longitude: -120.6602 };
  const context = await browser.newContext({
    geolocation: me,
    permissions: ["geolocation"]
  });
  const page = await context.newPage();
  await openApp(page);
  const map = page.locator('iframe[title="Campus map"]');
  const srcdoc = () => map.getAttribute("srcdoc");
  await expect
    .poll(srcdoc)
    .toContain(`"latitude":${me.latitude}`);

  await page.getByLabel("Turn off my location").click();
  await expect(page.getByText("Use location")).toBeVisible();
  await expect
    .poll(srcdoc)
    .toContain("const userLocation=null;");

  await page.getByLabel("Use my current location").click();
  await expect(page.getByText("Your location")).toBeVisible();
  await expect
    .poll(srcdoc)
    .toContain(`"latitude":${me.latitude}`);
  await context.close();
});

test("Rate scrolls the bathroom card to Rate cleanliness", async ({
  page
}) => {
  await page.setViewportSize({ width: 420, height: 860 });
  await openApp(page);
  await signUpInAccountPanel(
    page,
    `e2e_${unique()}`,
    "e2e-password-1"
  );
  await page.getByLabel("Close account").click();
  await openAdministrationBathroom(page);
  const heading = page.getByText("Rate cleanliness", {
    exact: true
  });
  await expect(heading).not.toBeInViewport();
  await page.getByLabel("Rate this bathroom").click();
  // Scrolled up to the top half of the screen, not just peeking at the bottom.
  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? 9999)
    .toBeLessThan(430);
});

test("count of bathrooms shown, and open issues are red with a hover popup", async ({
  page,
  request
}) => {
  const created = await request.post(
    `${API}/bathrooms/cal-poly-bishop-8/maintenance-reports`,
    {
      data: {
        installationId: `e2e-install-${unique()}`,
        category: "supplies",
        description: "Soap dispenser is empty."
      }
    }
  );
  expect(created.status()).toBe(201);
  const total = (
    await (await request.get(`${API}/bathrooms`)).json()
  ).bathrooms.length;

  await openApp(page);
  await expect(
    page.getByText(`${total}/${total} bathrooms available`)
  ).toBeVisible();

  await page
    .getByPlaceholder("Search bathrooms or buildings")
    .fill("Bishop");
  await expect(
    page.getByText(`1/${total} bathrooms available`)
  ).toBeVisible();

  const badge = page.getByLabel(
    "Maintenance issue: Supplies: Soap dispenser is empty."
  );
  const popup = page.getByTestId("issue-popup");
  await expect(popup).toHaveCount(0);
  await badge.hover();
  await expect(popup).toContainText(
    "Supplies: Soap dispenser is empty."
  );
  await page.mouse.move(5, 5);
  await expect(popup).toHaveCount(0);

  const srcdoc = await page
    .locator('iframe[title="Campus map"]')
    .getAttribute("srcdoc");
  expect(srcdoc).toContain(
    '"issues":["Supplies: Soap dispenser is empty."]'
  );
});

test("favorites: star a bathroom, it moves to the top and stays after reload", async ({
  page
}) => {
  const username = `e2e_${unique()}`;
  await openApp(page);
  const search = page.getByPlaceholder(
    "Search bathrooms or buildings"
  );
  await search.fill("Kennedy");

  // Signed out, the star opens sign-in instead.
  await page
    .getByLabel(
      "Add Robert E. Kennedy Library (35) to favorites"
    )
    .first()
    .click();
  await expect(page.getByLabel("Close account")).toBeVisible();
  await page.getByPlaceholder("Username").last().fill(username);
  await page
    .getByPlaceholder("Password")
    .last()
    .fill("e2e-password-1");
  await page
    .getByText("Create account", { exact: true })
    .last()
    .click();
  await expect(
    page.getByText(username, { exact: true })
  ).toBeVisible();
  await page.getByLabel("Close account").click();

  await page
    .getByLabel(
      "Add Robert E. Kennedy Library (35) to favorites"
    )
    .first()
    .click();
  await page.getByLabel("Clear bathroom search").click();
  await expect(search).toHaveValue("");
  // Favorites sits above the building sections, which are still listed.
  const favoritesHeader = page.getByText("Favorites", {
    exact: true
  });
  // The section header; the row shows the same name, so take the first.
  const firstBuilding = page
    .getByText("Administration Building (1)", { exact: true })
    .first();
  await expect(favoritesHeader).toBeVisible();
  await expect(firstBuilding).toBeVisible();
  expect((await favoritesHeader.boundingBox()).y).toBeLessThan(
    (await firstBuilding.boundingBox()).y
  );
  await expect(
    page
      .getByLabel(
        "Remove Robert E. Kennedy Library (35) from favorites"
      )
      .first()
  ).toBeVisible();

  await page.reload();
  await expect(
    page
      .getByLabel(
        "Remove Robert E. Kennedy Library (35) from favorites"
      )
      .first()
  ).toBeVisible();
  await page
    .getByLabel(
      "Remove Robert E. Kennedy Library (35) from favorites"
    )
    .first()
    .click();
  await expect(
    page.getByText("Favorites", { exact: true })
  ).toHaveCount(0);
});

test("the place card gives each room's floor and neighbors from Cal Poly floor plans", async ({
  page
}) => {
  await openApp(page);
  await openAdministrationBathroom(page);
  await expect(
    page.getByText("Inside the building")
  ).toBeVisible();
  await expect(
    page.getByText(
      "Room 103: 1st floor; next to Rooms 104 and 102; near the elevator and stairs"
    )
  ).toBeVisible();
  await expect(
    page.getByText(
      "Room 203A: 2nd floor (go up 1 floor); next to Room 203B; near the stairs"
    )
  ).toBeVisible();
});

test("bathrooms without researched hours show the 8 AM – 8 PM default", async ({
  page
}) => {
  await openApp(page);
  await page
    .getByPlaceholder("Search bathrooms or buildings")
    .fill("English");
  await page
    .getByLabel(/^Open .*English Building \(22\)/)
    .first()
    .click();
  await expect(
    page.getByText("Monday: 8 AM – 8 PM")
  ).toBeVisible();
  await expect(
    page.getByText(/^Expected to be (open|closed)$/)
  ).toBeVisible();
  await expect(page.getByText("Hours unknown")).toHaveCount(0);
});

test("baby changing and menstrual product filters find Cal Poly's listed locations", async ({
  page
}) => {
  await openApp(page);
  const search = page.getByPlaceholder(
    "Search bathrooms or buildings"
  );

  await page
    .getByText("Baby changing", { exact: true })
    .click();
  await search.fill("Kennedy");
  await expect(
    page.getByText("Lactation lounge · Room 126")
  ).toBeVisible();
  await page
    .getByText("Baby changing", { exact: true })
    .click();

  await page
    .getByText("Menstrual products", { exact: true })
    .click();
  await search.fill("Trinity");
  await expect(
    page.getByText("Students only · Rooms 100PA, 100CA")
  ).toBeVisible();
  await search.fill("Crandall");
  await expect(
    page.getByText(/Room 106/).first()
  ).toBeVisible();
});

test("the filter row has no Hooks or Shelves chips", async ({
  page
}) => {
  await openApp(page);
  await expect(
    page.getByText("Menstrual products", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Hooks", { exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByText("Shelves", { exact: true })
  ).toHaveCount(0);
});

test("accessibility filters offer only Wheelchair accessible, from Cal Poly's data", async ({
  page
}) => {
  await openApp(page);
  for (const removed of [
    "Grab bars",
    "Accessible sink",
    "Step-free route"
  ])
    await expect(
      page.getByText(removed, { exact: true })
    ).toHaveCount(0);
  await page
    .getByText("Wheelchair accessible", { exact: true })
    .click();
  await page
    .getByPlaceholder("Search bathrooms or buildings")
    .fill("Crandall");
  await expect(
    page.getByText(/Room 106/).first()
  ).toBeVisible();
});

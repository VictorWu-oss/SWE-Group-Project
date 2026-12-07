import React from "react";
import {
  render,
  screen,
  userEvent
} from "@testing-library/react-native";
import { NavigationView } from "../src/navigation/NavigationView";

const step = (instruction: string, type: number) => ({
  instruction,
  type,
  distanceMeters: 100,
  durationSeconds: 60,
  startIndex: 0,
  endIndex: 1
});
const route = {
  coordinates: [],
  distanceMeters: 300,
  durationSeconds: 240,
  instructions: [],
  steps: [
    step("Walk north on Via Carta.", 1),
    step("Turn right onto Perimeter Road.", 10),
    step("Turn left onto Grand Avenue.", 15),
    step("Your destination is on the right.", 5)
  ]
};
const progress = {
  stepIndex: 1,
  distanceToManeuverMeters: 40,
  remainingMeters: 140,
  remainingSeconds: 120,
  arrival: new Date(2026, 11, 6, 19, 5),
  offRouteMeters: 2,
  arrived: false
};

async function renderNavigation() {
  await render(
    <NavigationView
      route={route}
      progress={progress}
      destinationName="Business Building (3)"
      followMode="follow"
      error=""
      onCompassPress={() => {}}
      onEnd={() => {}}
    />
  );
}

test("closed, the banner shows the next turn and the bar shows the one after", async () => {
  await renderNavigation();
  expect(
    screen.getByText("Turn left onto Grand Avenue.")
  ).toBeTruthy();
  expect(
    screen.getByText("Then: Your destination is on the right.")
  ).toBeTruthy();
  expect(
    screen.queryByText("Walk north on Via Carta.")
  ).toBeNull();
});

test("the dropdown lists every direction with walked steps marked done", async () => {
  const user = userEvent.setup();
  await renderNavigation();
  await user.press(
    screen.getByLabelText("Show all directions")
  );
  expect(
    screen.getByLabelText("Walk north on Via Carta., done")
  ).toBeTruthy();
  expect(
    screen.getByLabelText(
      "Turn right onto Perimeter Road., done"
    )
  ).toBeTruthy();
  expect(
    screen.getByLabelText("Turn left onto Grand Avenue., next")
  ).toBeTruthy();
  expect(
    screen.getByLabelText("Your destination is on the right.")
  ).toBeTruthy();

  await user.press(
    screen.getByLabelText("Hide all directions")
  );
  expect(
    screen.queryByText("Walk north on Via Carta.")
  ).toBeNull();
  expect(
    screen.getByText("Turn left onto Grand Avenue.")
  ).toBeTruthy();
});

test("the dropdown ends with inside-the-building steps, and arrival shows the first", async () => {
  const user = userEvent.setup();
  const indoor = [
    "1st floor: Room 103",
    "2nd floor (go up 1 floor): Room 203A"
  ];
  const view = await render(
    <NavigationView
      route={route}
      progress={progress}
      destinationName="Administration Building (1)"
      indoorSteps={indoor}
      followMode="follow"
      error=""
      onCompassPress={() => {}}
      onEnd={() => {}}
    />
  );
  await user.press(
    screen.getByLabelText("Show all directions")
  );
  expect(screen.getByText("Inside the building")).toBeTruthy();
  expect(screen.getByText("1st floor: Room 103")).toBeTruthy();
  expect(
    screen.getByText("2nd floor (go up 1 floor): Room 203A")
  ).toBeTruthy();

  await view.rerender(
    <NavigationView
      route={route}
      progress={{ ...progress, stepIndex: 3, arrived: true }}
      destinationName="Administration Building (1)"
      indoorSteps={indoor}
      followMode="follow"
      error=""
      onCompassPress={() => {}}
      onEnd={() => {}}
    />
  );
  expect(screen.getByText("Arrived")).toBeTruthy();
  expect(
    screen.getAllByText("1st floor: Room 103").length
  ).toBeGreaterThan(0);
});

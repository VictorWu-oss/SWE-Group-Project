import React from "react";
import {
  render,
  screen,
  userEvent
} from "@testing-library/react-native";
import { MaintenanceReportsSection } from "../src/rating/MaintenanceReportsSection";
import {
  deleteMaintenanceReport,
  fetchMaintenanceReports,
  resolveMaintenanceReport,
  submitMaintenanceReport
} from "../src/main/api";

jest.mock("../src/main/api", () => ({
  fetchMaintenanceReports: jest.fn(),
  submitMaintenanceReport: jest.fn(),
  resolveMaintenanceReport: jest.fn(),
  deleteMaintenanceReport: jest.fn()
}));

const fetchReportsMock = jest.mocked(fetchMaintenanceReports);
const submitReportMock = jest.mocked(submitMaintenanceReport);
const resolveReportMock = jest.mocked(resolveMaintenanceReport);
const deleteReportMock = jest.mocked(deleteMaintenanceReport);

const savedReport = {
  id: 21,
  bathroomId: "bathroom-1",
  category: "supplies" as const,
  description: "Paper towels are out.",
  status: "open" as const,
  createdAt: "2026-11-20T20:00:00.000Z",
  updatedAt: "2026-11-20T20:00:00.000Z",
  resolvedAt: null,
  resolvedBy: null,
  canDelete: false
};

async function renderMaintenanceReports(
  accessToken: string | null = null
) {
  await render(
    <MaintenanceReportsSection
      bathroomId="bathroom-1"
      installationId="installation-12345678"
      accessToken={accessToken}
    />
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchReportsMock.mockResolvedValue([]);
});

test("student submits a maintenance issue and sees confirmation and the new report", async () => {
  const user = userEvent.setup();
  submitReportMock.mockResolvedValue(savedReport);
  await renderMaintenanceReports();

  expect(
    await screen.findByText("No maintenance reports yet.")
  ).toBeTruthy();

  await user.press(screen.getByText("supplies"));
  await user.type(
    screen.getByLabelText("Maintenance issue description"),
    "Paper towels are out."
  );

  expect(
    screen.getByRole("button", {
      name: "Submit maintenance report",
      disabled: false
    })
  ).toBeTruthy();
  const submitButton = screen.getByRole("button", {
    name: "Submit maintenance report"
  });
  await user.press(submitButton);

  expect(
    await screen.findByText(
      "Maintenance report submitted. It is not yet verified by staff."
    )
  ).toBeTruthy();
  expect(
    screen.getByText("Paper towels are out.")
  ).toBeTruthy();
  // Each report is its own card: category title, status pill, description.
  expect(screen.getByText("Supplies")).toBeTruthy();
  expect(screen.getByText("Submitted")).toBeTruthy();
  expect(submitReportMock).toHaveBeenCalledWith(
    "bathroom-1",
    "installation-12345678",
    "supplies",
    "Paper towels are out.",
    null
  );
});

test("student cannot submit a short description and sees recoverable API failure", async () => {
  const user = userEvent.setup();
  submitReportMock.mockRejectedValue(
    new Error("Service is unavailable.")
  );
  await renderMaintenanceReports();

  await user.press(screen.getByText("fixture"));
  const descriptionInput = screen.getByLabelText(
    "Maintenance issue description"
  );
  await user.type(descriptionInput, "sink");

  expect(
    screen.getByRole("button", {
      name: "Submit maintenance report",
      disabled: true
    })
  ).toBeTruthy();
  const submitButton = screen.getByRole("button", {
    name: "Submit maintenance report"
  });
  await user.press(submitButton);
  expect(submitReportMock).not.toHaveBeenCalled();

  await user.clear(descriptionInput);
  await user.type(descriptionInput, "The sink is leaking.");
  await user.press(submitButton);

  expect(
    await screen.findByText("Service is unavailable.")
  ).toBeTruthy();
  expect(
    screen.queryByText(
      "Maintenance report submitted. It is not yet verified by staff."
    )
  ).toBeNull();
  expect(
    screen.getByText("No maintenance reports yet.")
  ).toBeTruthy();
  expect(submitReportMock).toHaveBeenCalledTimes(1);
});

test("a signed-in user marks an open report resolved; the card turns resolved", async () => {
  const user = userEvent.setup();
  fetchReportsMock.mockResolvedValue([savedReport]);
  resolveReportMock.mockResolvedValue({
    ...savedReport,
    status: "resolved",
    resolvedAt: "2026-11-21T20:00:00.000Z",
    resolvedBy: "sam"
  });
  await renderMaintenanceReports("token-sam");

  expect(
    await screen.findByText("Needs attention")
  ).toBeTruthy();
  await user.press(screen.getByText("Mark resolved"));
  expect(resolveReportMock).toHaveBeenCalledWith(
    "bathroom-1",
    21,
    "token-sam"
  );
  expect(
    await screen.findByText(/^Resolved .+ by sam$/)
  ).toBeTruthy();
  expect(screen.queryByText("Mark resolved")).toBeNull();
});

test("signed out, open reports show no resolve button", async () => {
  fetchReportsMock.mockResolvedValue([savedReport]);
  await renderMaintenanceReports(null);
  expect(
    await screen.findByText("Needs attention")
  ).toBeTruthy();
  expect(screen.queryByText("Mark resolved")).toBeNull();
});

test("an admin can delete a report", async () => {
  const user = userEvent.setup();
  fetchReportsMock.mockResolvedValue([
    { ...savedReport, canDelete: true }
  ]);
  deleteReportMock.mockResolvedValue(undefined);
  await renderMaintenanceReports("token-admin");
  await user.press(
    await screen.findByLabelText("Delete report")
  );
  expect(deleteReportMock).toHaveBeenCalledWith(
    "bathroom-1",
    21,
    "token-admin"
  );
  expect(
    await screen.findByText("No maintenance reports yet.")
  ).toBeTruthy();
});

test("filing or resolving a report tells the parent so the red issue badge updates", async () => {
  const user = userEvent.setup();
  const onReportsChanged = jest.fn();
  submitReportMock.mockResolvedValue(savedReport);
  resolveReportMock.mockResolvedValue({
    ...savedReport,
    status: "resolved",
    resolvedAt: "2026-12-06T19:00:00.000Z",
    resolvedBy: "lia"
  });
  await render(
    <MaintenanceReportsSection
      bathroomId="bathroom-1"
      installationId="installation-12345678"
      accessToken="token"
      onReportsChanged={onReportsChanged}
    />
  );
  await screen.findByText("No maintenance reports yet.");
  await user.press(screen.getByText("supplies"));
  await user.type(
    screen.getByLabelText("Maintenance issue description"),
    "Paper towels are out."
  );
  await user.press(
    screen.getByRole("button", {
      name: "Submit maintenance report"
    })
  );
  await screen.findByText("Paper towels are out.");
  expect(onReportsChanged).toHaveBeenCalledTimes(1);

  await user.press(screen.getByText("Mark resolved"));
  await screen.findByText(/Resolved .* by lia/);
  expect(onReportsChanged).toHaveBeenCalledTimes(2);
});

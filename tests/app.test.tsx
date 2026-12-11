import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import App from "../src/App";

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
});

describe("Stepwise interface", () => {
  it("solves from the composer and renders the working", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("heading", { name: /maths that/i })).toBeInTheDocument();
    const field = screen.getByLabelText(/your problem/i);
    await user.type(field, "2x + 5 = 17");
    await user.click(screen.getByRole("button", { name: /^solve$/i }));

    expect(await screen.findByRole("heading", { name: /here’s the working/i })).toBeInTheDocument();
    expect(document.querySelectorAll(".step").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/tier a/i).length).toBeGreaterThan(0);
    expect(document.getElementById("solution")?.textContent).toContain("6");
  });

  it("filters the topic library and solves a picked example", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Topics" }));
    const library = screen.getByRole("complementary", { name: /topic library/i });
    const search = within(library).getByLabelText(/search topics/i);
    await user.type(search, "quadratic");

    const summary = within(library).getByText("Quadratic equations").closest("summary");
    expect(summary).not.toBeNull();
    await user.click(summary as HTMLElement);

    await user.click(within(library).getByRole("button", { name: "x^2 - 5x + 6 = 0" }));
    expect(await screen.findByRole("heading", { name: /here’s the working/i })).toBeInTheDocument();
    expect(document.getElementById("solution")?.textContent).toMatch(/quadratic/i);
  });

  it("keeps recent problems and reopens them from history", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/your problem/i), "3/4 + 5/6");
    await user.click(screen.getByRole("button", { name: /^solve$/i }));
    await screen.findByRole("heading", { name: /here’s the working/i });

    await user.click(screen.getByRole("button", { name: /history/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/recent problems/i)).toBeInTheDocument();
    const entry = within(dialog).getByRole("button", { name: /3\/4 \+ 5\/6/i });
    await user.click(entry);

    expect(await screen.findByRole("heading", { name: /here’s the working/i })).toBeInTheDocument();
    expect(document.getElementById("solution")?.textContent).toContain("19");
  });

  it("solves a problem from a share URL", async () => {
    window.location.hash = `#q=${encodeURIComponent("x^2 - 9 = 0")}`;
    render(<App />);

    expect(await screen.findByRole("heading", { name: /here’s the working/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/your problem/i)).toHaveValue("x^2 - 9 = 0");
    expect(document.getElementById("solution")?.textContent).toMatch(/x/);
  });

  it("switches theme and remembers the choice", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(document.documentElement.dataset.theme).toBe("light");
    await user.click(screen.getByRole("button", { name: /switch to dark mode/i }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem("stepwise.theme")).toBe("dark");
  });

  it("shows a useful error for unreadable input", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/your problem/i), "@@@");
    await user.click(screen.getByRole("button", { name: /^solve$/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/could not solve/i);
    expect(alert).toHaveTextContent(/read that expression/i);
  });
});

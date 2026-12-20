import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

beforeAll(() => {
  if (!HTMLElement.prototype.hasPointerCapture) {
    HTMLElement.prototype.hasPointerCapture = () => false;
  }
  if (!HTMLElement.prototype.releasePointerCapture) {
    HTMLElement.prototype.releasePointerCapture = () => {};
  }
  if (!HTMLElement.prototype.scrollIntoView) {
    HTMLElement.prototype.scrollIntoView = () => {};
  }
});

const createMutate = jest.fn(async () => ({
  id: "listing-123",
  type: "COLLAB",
  version: 1,
}));
const patchMutate = jest.fn(async ({ id }: { id: string }) => ({
  id,
  type: "COLLAB",
  version: 2,
  title: "Summer Launch",
  categoryCodes: ["INFLUENCER"],
  isRemote: true,
  cityIds: [],
  compensation: { budgetMinPaise: 1500000, budgetMaxPaise: 3500000 },
  applyBy: "2099-12-31",
}));
const submitMutate = jest.fn(async (id: string) => ({
  id,
  status: "UNDER_REVIEW",
  title: "Summer Launch",
  categoryCodes: ["INFLUENCER"],
  isRemote: true,
  cityIds: [],
  compensation: { budgetMinPaise: 1500000, budgetMaxPaise: 3500000 },
  applyBy: "2099-12-31",
}));

jest.mock("@/services/catalog", () => ({
  useCatalog: () => ({
    data: {
      categories: [
        {
          code: "INFLUENCER",
          kind: "TALENT",
          track: "CREATOR",
          label: "Influencer / Creator",
        },
      ],
      cities: [
        { id: 1, label: "Hyderabad", state: "Telangana", stateCode: "36" },
      ],
      languages: [{ code: "en", label: "English" }],
    },
  }),
  catalogLookups: () => ({
    category: (c?: string) => c ?? "",
    city: (id?: number) => String(id ?? ""),
  }),
}));

jest.mock("@/services/listings", () => ({
  useCreateListing: () => ({ mutateAsync: createMutate, isPending: false }),
  usePatchListingById: () => ({ mutateAsync: patchMutate, isPending: false }),
  useSubmitListingById: () => ({ mutateAsync: submitMutate, isPending: false }),
}));

jest.mock("@/lib/toast/toast-api", () => ({
  showSuccessToast: jest.fn(),
}));

import { CreateCampaignDrawer } from "@/app/(app)/(company)/company/components/create-campaign-drawer";

describe("CreateCampaignDrawer", () => {
  beforeEach(() => {
    createMutate.mockClear();
    patchMutate.mockClear();
    submitMutate.mockClear();
  });

  it("shows each brief validation message once when required fields are empty", async () => {
    const user = userEvent.setup();
    render(
      <CreateCampaignDrawer
        open
        initialType="COLLAB"
        onOpenChange={() => {}}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Continue to budget/ }),
    );

    expect(
      screen.getAllByText(
        "Enter a clear campaign title (at least 5 characters).",
      ),
    ).toHaveLength(1);
    expect(
      screen.getAllByText("Write a brief of at least 20 characters."),
    ).toHaveLength(1);
    expect(createMutate).not.toHaveBeenCalled();
  });

  it("creates the draft and patches the returned id on the first click", async () => {
    const user = userEvent.setup();
    render(
      <CreateCampaignDrawer
        open
        initialType="COLLAB"
        onOpenChange={() => {}}
      />,
    );

    await user.type(screen.getByLabelText(/Campaign title/), "Summer Launch");
    await user.click(screen.getByRole("combobox", { name: /Category/ }));
    await user.click(
      screen.getByRole("option", { name: "Influencer / Creator" }),
    );
    await user.type(
      screen.getByLabelText(/Campaign brief/),
      "Looking for lifestyle creators to film reels in Hyderabad.",
    );

    await user.click(
      screen.getByRole("button", { name: /Continue to budget/ }),
    );

    expect(createMutate).toHaveBeenCalledWith("COLLAB");
    expect(patchMutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "listing-123" }),
    );
    expect(await screen.findByText("Budget and publish")).toBeInTheDocument();
  });
});

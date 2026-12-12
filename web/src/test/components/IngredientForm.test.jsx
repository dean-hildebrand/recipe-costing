import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import IngredientForm from "../../components/ingredients/IngredientForm"
import { createIngredient, updateIngredient } from "../../api"

vi.mock("../../api")

const units = {
  g: "mass",
  kg: "mass",
  ml: "volume",
  l: "volume",
  each: "count",
}

const carrots = {
  id: 2,
  name: "Carrots",
  purchase_unit: "kg",
  purchase_price_cents: 425,
  purchase_quantity: "5.0",
  yield_percent: "90.0",
  recipes_count: 2,
}

beforeEach(() => vi.resetAllMocks())

describe("IngredientForm", () => {
  it("sends the price in cents", async () => {
    createIngredient.mockResolvedValue({ id: 1, name: "Butter" })
    const user = userEvent.setup()
    render(
      <IngredientForm
        onSaved={vi.fn()}
        setSuccessMessage={vi.fn()}
        units={units}
      />,
    )

    await user.type(screen.getByLabelText(/name/i), "Butter")
    await user.type(screen.getByLabelText(/price/i), "9.50")
    await user.click(screen.getByRole("button", { name: /add/i }))

    expect(createIngredient).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Butter", purchase_price_cents: 950 }),
    )
  })

  it("shows server errors next to the field", async () => {
    createIngredient.mockRejectedValue({
      errors: { name: ["has already been taken"] },
    })
    const user = userEvent.setup()
    render(
      <IngredientForm
        onSaved={vi.fn()}
        setSuccessMessage={vi.fn()}
        units={units}
      />,
    )

    await user.click(screen.getByRole("button", { name: /add/i }))

    expect(
      await screen.findByText("has already been taken"),
    ).toBeInTheDocument()
  })

  describe("editing an ingredient", () => {
    function renderForm(ingredient = carrots) {
      const user = userEvent.setup()
      render(
        <IngredientForm
          onSaved={vi.fn()}
          setSuccessMessage={vi.fn()}
          units={units}
          ingredientToEdit={ingredient}
        />,
      )
      const updateBtn = screen.getByRole("button", {
        name: /Update Ingredient/i,
      })
      const input = screen.getByLabelText(/name/i)
      return { user, input, updateBtn }
    }

    beforeEach(() =>
      updateIngredient.mockResolvedValue({ ...carrots, name: "New Carrots" }),
    )

    it("asks for confirmation instead of saving", async () => {
      const { user, input, updateBtn } = renderForm()

      await user.clear(input)
      await user.type(input, "New Carrots")
      await user.click(updateBtn)
      const dialogBox = screen.getByRole("alertdialog")

      expect(updateIngredient).not.toHaveBeenCalled()
      expect(dialogBox).toHaveTextContent(/Carrots.*New Carrots/)
    })

    it("sends the rename once after confirming", async () => {
      const { user, input, updateBtn } = renderForm()

      await user.clear(input)
      await user.type(input, "New Carrots")
      await user.click(updateBtn)

      const renameBtn = screen.getByRole("button", { name: /Rename/i })

      await user.click(renameBtn)

      expect(updateIngredient).toHaveBeenCalledTimes(1)
      expect(updateIngredient).toHaveBeenCalledWith(
        carrots.id,
        expect.objectContaining({ name: "New Carrots" }),
      )

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    })

    it("cancel button closes the dialog and keeps the edit", async () => {
      const { user, input, updateBtn } = renderForm()

      await user.clear(input)
      await user.type(input, "New Carrots")
      await user.click(updateBtn)

      const cancelBtn = screen.getByRole("button", { name: /Cancel/i })

      await user.click(cancelBtn)

      expect(updateIngredient).not.toHaveBeenCalled()
      expect(input).toHaveValue("New Carrots")

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    })

    it("closes the dialog when the name is edited again", async () => {
      const { user, input, updateBtn } = renderForm()

      await user.clear(input)
      await user.type(input, "New Carrots")
      await user.click(updateBtn)
      await user.type(input, "a")

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
      expect(updateBtn).toBeEnabled()
    })

    it("saves a price-only change without asking", async () => {
      const { user, updateBtn } = renderForm()

      const priceInput = screen.getByLabelText(/Purchase Price/i)

      await user.clear(priceInput)
      await user.type(priceInput, "12")
      await user.click(updateBtn)

      expect(updateIngredient).toHaveBeenCalledTimes(1)
      expect(updateIngredient).toHaveBeenCalledWith(
        carrots.id,
        expect.objectContaining({ purchase_price_cents: 1200 }),
      )

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    })

    it("renaming an unused ingredient doesn't ask", async () => {
      const { user, input, updateBtn } = renderForm({
        ...carrots,
        recipes_count: 0,
      })

      await user.clear(input)
      await user.type(input, "New Carrots")
      await user.click(updateBtn)

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
      expect(updateIngredient).toHaveBeenCalledTimes(1)
    })

    it("trailing spaces don't count as a rename", async () => {
      const { user, input, updateBtn } = renderForm()

      await user.type(input, "  ")
      await user.click(updateBtn)

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
      expect(updateIngredient).toHaveBeenCalledTimes(1)
    })
  })
})

import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import RecipeEditor from "../../components/recipes/RecipeEditor"
import {
  getIngredients,
  getUnits,
  getRecipe,
  previewRecipe,
  updateRecipe,
} from "../../api"

vi.mock("../../api")

const recipe = {
  id: 3,
  name: "Braised Beef Chuck with Root Vegetables",
  servings: 6,
  menu_price_cents: 2600,
  notes: "Dredge in flour, sear hard, braise covered at 160C for 3 hours.",
  batch_cost_cents: 3115,
  plate_cost_cents: 519,
  food_cost_percent: "32.0",
  margin_cents: 2081,
  recipe_ingredients: [
    {
      id: 17,
      ingredient_id: 2,
      ingredient: {
        id: 2,
        name: "Beef chuck",
        purchase_unit: "kg",
      },
      quantity: "1.5",
      unit: "kg",
      cost_cents: 2471,
    },
    {
      id: 18,
      ingredient_id: 10,
      ingredient: {
        id: 10,
        name: "Yellow onion",
        purchase_unit: "kg",
      },
      quantity: "300.0",
      unit: "g",
      cost_cents: 32,
    },
    {
      id: 19,
      ingredient_id: 12,
      ingredient: {
        id: 12,
        name: "Carrots",
        purchase_unit: "kg",
      },
      quantity: "400.0",
      unit: "g",
      cost_cents: 40,
    },
    {
      id: 20,
      ingredient_id: 11,
      ingredient: {
        id: 11,
        name: "Garlic",
        purchase_unit: "kg",
      },
      quantity: "30.0",
      unit: "g",
      cost_cents: 30,
    },
  ],
}

const ingredients = [
  {
    id: 2,
    name: "Beef chuck",
    purchase_quantity: 2.0,
    purchase_unit: "kg",
    purchase_price_cents: 2800,
    yield_percent: 85.0,
  },
  {
    id: 10,
    name: "Yellow onion",
    purchase_quantity: 5.0,
    purchase_unit: "kg",
    purchase_price_cents: 475,
    yield_percent: 90.0,
  },
  {
    id: 12,
    name: "Carrots",
    purchase_quantity: 5.0,
    purchase_unit: "kg",
    purchase_price_cents: 425,
    yield_percent: 85.0,
  },
  {
    id: 11,
    name: "Garlic",
    purchase_quantity: 1.0,
    purchase_unit: "kg",
    purchase_price_cents: 850,
    yield_percent: "85.0",
  },
  {
    id: 30,
    name: "Cheese",
    purchase_quantity: 1.0,
    purchase_unit: "kg",
    purchase_price_cents: 850,
    yield_percent: "90.0",
  },
]

const units = {
  g: "mass",
  kg: "mass",
  ml: "volume",
  l: "volume",
  each: "count",
}

beforeEach(() => {
  vi.resetAllMocks()
  getIngredients.mockResolvedValue(ingredients)
  getUnits.mockResolvedValue(units)
  getRecipe.mockResolvedValue(recipe)
  previewRecipe.mockResolvedValue(recipe)
  updateRecipe.mockResolvedValue(recipe)
})

describe("food cost percentage", () => {
  it("shows warning text when food cost above 30%", async () => {
    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByText("32.0%")

    expect(screen.getByText(/above 30%/)).toBeInTheDocument()
  })

  it("does not show the warning text when food cost is at or below 30%", async () => {
    getRecipe.mockResolvedValue({ ...recipe, food_cost_percent: "10.3" })
    previewRecipe.mockResolvedValue({ ...recipe, food_cost_percent: "10.3" })

    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByText("10.3%")

    expect(screen.queryByText(/above 30%/)).not.toBeInTheDocument()
  })
})

describe("saving recipe", () => {
  it("sends removed, kept and new lines in one PATCH", async () => {
    const user = userEvent.setup()

    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByDisplayValue(recipe.name)

    await user.click(
      screen.getByRole("button", { name: "Remove Yellow onion" }),
    )
    const addIngredientBtn = screen.getByRole("button", {
      name: /Add Ingredient/i,
    })
    await user.click(addIngredientBtn)

    const quantityInput = screen
      .getAllByRole("textbox", {
        name: "ingredient-quantity",
      })
      .at(-1)
    const ingredientSelect = screen
      .getAllByRole("combobox", {
        name: "ingredient-select",
      })
      .at(-1)

    await user.selectOptions(ingredientSelect, "Cheese")
    await user.type(quantityInput, "200")

    // choosing an ingredient defaults the unit to its purchase unit
    expect(
      screen.getAllByRole("combobox", { name: "unit-select" }).at(-1),
    ).toHaveValue("kg")

    await user.click(screen.getByRole("button", { name: /save/i }))

    expect(updateRecipe).toHaveBeenCalledTimes(1)
    const [id, payload] = updateRecipe.mock.calls[0]
    expect(id).toBe(recipe.id)

    const lines = payload.recipe_ingredients_attributes

    // removed: Yellow onion's line
    expect(lines).toContainEqual(
      expect.objectContaining({ id: 18, _destroy: true }),
    )

    // kept: the other existing lines keep their ids
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 17, ingredient_id: 2 }),
        expect.objectContaining({ id: 19, ingredient_id: 12 }),
        expect.objectContaining({ id: 20, ingredient_id: 11 }),
      ]),
    )

    // new: Cheese, with no id so the server creates it
    const cheese = lines.find((line) => line.ingredient_id === 30)
    expect(cheese).toMatchObject({ quantity: "200", unit: "kg" })
    expect(cheese).not.toHaveProperty("id")
  })

  it("saving twice doesn't re-create new lines", async () => {
    // What the server returns after the first save: onion gone, Cheese saved
    // with a server-assigned line id.
    const savedRecipe = {
      ...recipe,
      recipe_ingredients: [
        ...recipe.recipe_ingredients.filter((line) => line.id !== 18),
        {
          id: 21,
          ingredient_id: 30,
          ingredient: { id: 30, name: "Cheese", purchase_unit: "kg" },
          quantity: "200.0",
          unit: "kg",
          cost_cents: 189,
        },
      ],
    }
    updateRecipe.mockResolvedValueOnce(savedRecipe)

    const user = userEvent.setup()
    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByDisplayValue(recipe.name)

    await user.click(
      screen.getByRole("button", { name: "Remove Yellow onion" }),
    )
    await user.click(screen.getByRole("button", { name: /Add Ingredient/i }))
    await user.selectOptions(
      screen.getAllByRole("combobox", { name: "ingredient-select" }).at(-1),
      "Cheese",
    )
    await user.type(
      screen.getAllByRole("textbox", { name: "ingredient-quantity" }).at(-1),
      "200",
    )

    await user.click(screen.getByRole("button", { name: /save/i }))
    // the success message only appears once the first PATCH has resolved
    await screen.findByRole("status")
    await user.click(screen.getByRole("button", { name: /save/i }))

    expect(updateRecipe).toHaveBeenCalledTimes(2)
    const lines = updateRecipe.mock.calls[1][1].recipe_ingredients_attributes

    // Cheese now carries the id the server gave it, so it's updated, not re-created
    const cheese = lines.find((line) => line.ingredient_id === 30)
    expect(cheese).toMatchObject({ id: 21 })

    // the onion's _destroy was applied by the first save; don't send it again
    expect(lines.some((line) => line._destroy)).toBe(false)
    expect(lines).toHaveLength(4)
  })
})

describe("save errors", () => {
  // Same shape api.js throws for a non-2xx response
  const apiError = (status, errors) =>
    Object.assign(new Error(`Request failed: ${status}`), { status, errors })

  const renderEditor = async () => {
    const user = userEvent.setup()
    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByDisplayValue(recipe.name)
    return user
  }

  it("shows the server's name error after a failed save", async () => {
    updateRecipe.mockRejectedValueOnce(
      apiError(422, { name: ["has already been taken"] }),
    )
    const user = await renderEditor()

    await user.click(screen.getByRole("button", { name: /save/i }))

    expect(
      await screen.findByText(/has already been taken/),
    ).toBeInTheDocument()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("shows line errors from a failed save", async () => {
    // Preview skips incomplete lines, so only a save can produce this error
    updateRecipe.mockRejectedValueOnce(
      apiError(422, { "recipe_ingredients[4].quantity": ["is not a number"] }),
    )
    const user = await renderEditor()

    await user.click(screen.getByRole("button", { name: /save/i }))

    expect(await screen.findByText(/is not a number/)).toBeInTheDocument()
  })

  it("shows a general error when the request itself fails", async () => {
    // fetch throws a TypeError with no .errors when the network is down
    updateRecipe.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    const user = await renderEditor()

    await user.click(screen.getByRole("button", { name: /save/i }))

    expect(await screen.findByText(/Failed to fetch/)).toBeInTheDocument()
  })

  it("keeps the user's edits and re-enables Save after a failed save", async () => {
    updateRecipe.mockRejectedValueOnce(
      apiError(422, { name: ["has already been taken"] }),
    )
    const user = await renderEditor()

    const nameInput = screen.getByRole("textbox", { name: /recipe name/i })
    await user.clear(nameInput)
    await user.type(nameInput, "Beef Stew")
    await user.click(screen.getByRole("button", { name: /save/i }))
    await screen.findByText(/has already been taken/)

    expect(nameInput).toHaveValue("Beef Stew")
    expect(screen.getByRole("button", { name: /save/i })).toBeEnabled()
  })

  it("clears a save error once the user edits the form", async () => {
    updateRecipe.mockRejectedValueOnce(
      apiError(422, { name: ["has already been taken"] }),
    )
    const user = await renderEditor()

    await user.click(screen.getByRole("button", { name: /save/i }))
    await screen.findByText(/has already been taken/)

    await user.type(
      screen.getByRole("textbox", { name: /recipe name/i }),
      " II",
    )

    expect(screen.queryByText(/has already been taken/)).not.toBeInTheDocument()
  })
})

describe("save success message", () => {
  it("stays after the save and clears once the user edits the form", async () => {
    const user = userEvent.setup()
    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByDisplayValue(recipe.name)

    await user.click(screen.getByRole("button", { name: /save/i }))
    // still there after the save has reset the form state
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Recipe Updated!",
    )

    await user.click(screen.getByRole("button", { name: /Add Ingredient/i }))

    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })
})

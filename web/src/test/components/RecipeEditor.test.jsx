import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import RecipeEditor from "../../components/recipes/RecipeEditor"
import { getIngredients, getUnits, getRecipe, previewRecipe } from "../../api"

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
    purchase_quantity: "1.0",
    purchase_unit: "kg",
    purchase_price_cents: 850,
    yield_percent: "85.0",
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
})

describe("food cost percentage", () => {
  it("shows warning text when food cost above 30%", async () => {
    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByText("32.0")

    expect(screen.queryByText(/above 30%/)).toBeInTheDocument()
  })

  it("does not show the warning text when food cost is at or below 30%", async () => {
    getRecipe.mockResolvedValue({ ...recipe, food_cost_percent: "10.3" })
    previewRecipe.mockResolvedValue({ ...recipe, food_cost_percent: "10.3" })
    screen.debug()
    render(<RecipeEditor recipeId={recipe.id} onBack={() => {}} />)
    await screen.findByText("10.3%")

    expect(screen.queryByText(/above 30%/)).not.toBeInTheDocument()
  })
})

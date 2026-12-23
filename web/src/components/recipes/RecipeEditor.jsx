import { useState, useEffect } from "react"
import {
  getRecipe,
  getIngredients,
  getUnits,
  previewRecipe,
  updateRecipe,
} from "../../api"
import { centsToEuros, formatCents, eurosToCents } from "../../format"

const FOOD_COST_TARGET_PERCENTAGE = 30

const EMPTY_FORM = {
  name: "",
  servings: "",
  menu_price: "",
  notes: "",
  lines: [],
}

const toFormState = ({
  name,
  servings,
  menu_price_cents,
  notes,
  recipe_ingredients,
}) => ({
  name,
  servings,
  menu_price: centsToEuros(menu_price_cents),
  notes: notes ?? "",
  lines: recipe_ingredients.map(({ id, ingredient_id, quantity, unit }) => ({
    key: crypto.randomUUID(),
    id,
    ingredient_id,
    quantity,
    unit,
  })),
})

// server only accepts unique ingredients
const costsByKey = (sentLines, responseLines) => {
  const costByIngredient = Object.fromEntries(
    responseLines.map((line) => [line.ingredient_id, line.cost_cents]),
  )
  return Object.fromEntries(
    sentLines.map((line) => [
      line.key,
      costByIngredient[Number(line.ingredient_id)],
    ]),
  )
}

const previewableLines = (lines) => {
  const newLines = lines.filter(
    (line) =>
      line._destroy != true &&
      line.ingredient_id != "" &&
      line.quantity != "" &&
      line.unit != "",
  )
  return newLines
}

const previewLines = (lines) =>
  previewableLines(lines).map(({ ingredient_id, quantity, unit }) => ({
    ingredient_id,
    quantity,
    unit,
  }))

const saveLines = (lines) =>
  lines.map((line) => {
    const { id, ingredient_id, quantity, unit, _destroy } = line
    if (_destroy) {
      return { id: id, _destroy: _destroy }
    } else {
      return {
        ...(id && { id }),
        ingredient_id,
        quantity,
        unit,
      }
    }
  })

const toPayload = ({ lines, menu_price, ...rest }, toLineAttributes) => ({
  ...rest,
  menu_price_cents: eurosToCents(menu_price),
  recipe_ingredients_attributes: toLineAttributes(lines),
})

// Line errors are keyed "recipe_ingredients" (a whole-recipe rule, like a
// repeated ingredient) or "recipe_ingredients[1].quantity" (one line, indexed by
// its position in the submitted recipe_ingredients_attributes array).
const lineMessages = (errors) =>
  Object.entries(errors)
    .filter(([field]) => field.startsWith("recipe_ingredients"))
    .flatMap(([, messages]) => messages)

const getIngredient = (ingredientId, ingredients) => {
  if (!ingredientId) return null
  const ingredient = ingredients.find(
    (ingredient) => Number(ingredientId) === ingredient.id,
  )
  return ingredient
}

const compatibleUnits = (ingredientId, ingredients, units) => {
  const ingredient = getIngredient(ingredientId, ingredients)
  const dimension = units[ingredient?.purchase_unit]
  const matchingUnits = Object.entries(units).filter(([, dim]) => {
    return dim === dimension
  })
  return matchingUnits.map(([name]) => name)
}

const RecipeEditor = ({ recipeId, onBack }) => {
  const [ingredients, setIngredients] = useState(null)
  const [units, setUnits] = useState(null)
  const [recipe, setRecipe] = useState(null)
  const [error, setError] = useState(null)
  const [previewError, setPreviewError] = useState({})
  const [recipeFormData, setRecipeFormData] = useState(EMPTY_FORM)
  const { name, servings, menu_price, notes, lines } = recipeFormData
  const [preview, setPreview] = useState(null)
  const [lineCosts, setLineCosts] = useState({})
  const [recipeSaveErrors, setRecipeSaveErrors] = useState({})
  const [recipeSubmitting, setRecipeSubmitting] = useState(false)
  const [recipeUpdateSuccessMessage, setRecipeUpdateSuccessMessage] =
    useState(null)

  useEffect(() => {
    const load = async () => {
      try {
        const [ingredients, units, recipe] = await Promise.all([
          getIngredients(),
          getUnits(),
          getRecipe(recipeId),
        ])
        setIngredients(ingredients)
        setUnits(units)
        setRecipe(recipe)
        setPreview(recipe)
        setRecipeFormData(toFormState(recipe))
      } catch (error) {
        setError(error)
      }
    }
    load()
  }, [recipeId])

  useEffect(() => {
    if (!recipe) return
    const controller = new AbortController()

    const updatePreviewCosts = async () => {
      try {
        const payload = toPayload(recipeFormData, previewLines)
        const previewResult = await previewRecipe(payload, controller.signal)
        setPreview(previewResult)
        const sentLines = previewableLines(recipeFormData.lines)
        const resLines = previewResult.recipe_ingredients
        setLineCosts(costsByKey(sentLines, resLines))
        setPreviewError({})
      } catch (error) {
        if (error.name === "AbortError") return
        // 422s carry { field: [messages] }; network errors and 404s don't
        setPreviewError(error.errors ?? { base: [error.message] })
      }
    }
    const timer = setTimeout(() => {
      updatePreviewCosts()
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [recipe, recipeFormData])

  const handleRecipeSubmit = async (e) => {
    e.preventDefault()
    setRecipeSubmitting(true)
    setRecipeSaveErrors({})
    setRecipeUpdateSuccessMessage(null)
    try {
      const payload = toPayload(recipeFormData, saveLines)
      const result = await updateRecipe(recipe.id, payload)
      setRecipe(result)
      setRecipeFormData(toFormState(result))
      setRecipeUpdateSuccessMessage("Recipe Updated!")
    } catch (error) {
      setRecipeSaveErrors(error.errors ?? { base: [error.message] })
    } finally {
      setRecipeSubmitting(false)
    }
  }

  // Every user edit goes through here. Clear messages/errors on edit
  const editForm = (update) => {
    setRecipeSaveErrors({})
    setRecipeUpdateSuccessMessage(null)
    setRecipeFormData(update)
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    editForm((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleLineChange = (key, e) => {
    const { name, value } = e.target
    const newIngredient =
      name === "ingredient_id" ? getIngredient(value, ingredients) : null

    editForm((prev) => ({
      ...prev,
      lines: prev.lines.map((line) =>
        line.key === key
          ? name === "ingredient_id"
            ? {
                ...line,
                ingredient_id: newIngredient?.id ?? "",
                unit: newIngredient?.purchase_unit ?? "",
              }
            : { ...line, [name]: value }
          : line,
      ),
    }))
  }

  const removeHandler = (key) => {
    editForm((prev) => ({
      ...prev,
      lines: prev.lines.flatMap((line) => {
        if (key === line.key) {
          if (line.id) {
            return [{ ...line, _destroy: true }]
          } else {
            return []
          }
        }
        return [line]
      }),
    }))
  }

  const handleAddLine = () => {
    const newLine = {
      key: crypto.randomUUID(),
      ingredient_id: "",
      quantity: "",
      unit: "",
    }
    editForm((prev) => ({
      ...prev,
      lines: [...prev.lines, newLine],
    }))
  }

  const isOverFoodCostTarget =
    Number(preview?.food_cost_percent) > FOOD_COST_TARGET_PERCENTAGE

  // Save errors can mention lines preview never sends (incomplete ones), so
  // show both. The Set drops a message that both requests reported.
  const lineErrors = [
    ...new Set([
      ...lineMessages(previewError),
      ...lineMessages(recipeSaveErrors),
    ]),
  ]
  const hasPreviewError = Object.keys(previewError).length > 0

  if (error) return <p>Couldn't load recipe: {error.message}</p>
  if (!recipe) return <p>Loading...</p>

  return (
    <>
      {recipeUpdateSuccessMessage && (
        <p role="status">{recipeUpdateSuccessMessage}</p>
      )}
      <button onClick={onBack}>Back</button>
      <h2>{recipe.name}</h2>
      {recipeSaveErrors.name && (
        <p className="field-error">
          Something went wrong: {recipeSaveErrors.name.join(", ")}
        </p>
      )}
      {previewError.base && (
        <p className="field-error">
          Couldn't update costs: {previewError.base.join(", ")}
        </p>
      )}
      {preview && (
        <div className={hasPreviewError ? "totals stale" : "totals"}>
          <p>
            Batch cost:
            <span className="totals-item">
              {formatCents(preview.batch_cost_cents)}
            </span>
          </p>
          <p>
            Plate cost:
            <span className="totals-item">
              {formatCents(preview.plate_cost_cents)}
            </span>
          </p>
          <p>
            Food cost percentage:
            <span
              className={
                isOverFoodCostTarget ? "totals-item over-target" : "totals-item"
              }
            >
              {preview.food_cost_percent
                ? preview.food_cost_percent + "%"
                : "-"}
            </span>
          </p>
          <p>
            Margin:
            <span className="totals-item">
              {formatCents(preview.margin_cents)}
            </span>
          </p>
        </div>
      )}
      {isOverFoodCostTarget && (
        <p className="over-target banner">
          Your food cost percentage is above {FOOD_COST_TARGET_PERCENTAGE}%
        </p>
      )}
      <form className="recipe" onSubmit={handleRecipeSubmit}>
        <div className="main-recipe">
          <button type="submit" disabled={recipeSubmitting}>
            Save Recipe
          </button>
          {recipeSaveErrors.base && (
            <p className="field-error">
              Something went wrong: {recipeSaveErrors.base.join(", ")}
            </p>
          )}
          <label>
            Recipe Name:
            <input name="name" value={name} onChange={handleChange} />
          </label>
          <label>
            Servings:
            <input name="servings" value={servings} onChange={handleChange} />
          </label>
          {previewError.servings && (
            <p className="field-error">{previewError.servings.join(", ")}</p>
          )}
          <label>
            Menu price:
            <input
              name="menu_price"
              value={menu_price}
              onChange={handleChange}
            />
          </label>
          {previewError.menu_price_cents && (
            <p className="field-error">
              {previewError.menu_price_cents.join(", ")}
            </p>
          )}
          <label>
            Notes:
            <textarea
              name="notes"
              value={notes}
              rows={(notes.length + 10) / 35}
              onChange={handleChange}
            />
          </label>
        </div>
        <div className="recipe-ingredients">
          <span className="field-heading">Ingredients:</span>
          {lineErrors.map((message) => (
            <p className="field-error" key={message}>
              {message}
            </p>
          ))}
          <div className="ingredient-lines">
            <div
              className="ingredient-row ingredient-header"
              aria-hidden="true"
            >
              <span />
              <span>Ingredient</span>
              <span>Qty</span>
              <span>Unit</span>
              <span className="line-cost">Cost</span>
            </div>
            {lines
              .filter((line) => line._destroy != true)
              .map(({ key, ingredient_id, quantity, unit }) => (
                <div className="ingredient-row" key={key}>
                  <button
                    className="danger"
                    type="button"
                    aria-label={`Remove ${getIngredient(ingredient_id, ingredients)?.name ?? "ingredient"}`}
                    onClick={() => removeHandler(key)}
                  >
                    Remove
                  </button>
                  <select
                    aria-label="ingredient-select"
                    name="ingredient_id"
                    value={ingredient_id}
                    onChange={(e) => handleLineChange(key, e)}
                  >
                    <option value="">Choose ingredient...</option>
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="ingredient-quantity"
                    name="quantity"
                    value={quantity}
                    onChange={(e) => handleLineChange(key, e)}
                  />
                  <select
                    aria-label="unit-select"
                    name="unit"
                    value={unit}
                    onChange={(e) => handleLineChange(key, e)}
                  >
                    <option value="">Unit</option>
                    {compatibleUnits(ingredient_id, ingredients, units).map(
                      (u) => (
                        <option key={u}>{u}</option>
                      ),
                    )}
                  </select>
                  <span className="line-cost">
                    {formatCents(lineCosts[key]) ?? "–"}
                  </span>
                </div>
              ))}
          </div>
          <button className="add-line" type="button" onClick={handleAddLine}>
            Add Ingredient
          </button>
        </div>
      </form>
    </>
  )
}

export default RecipeEditor

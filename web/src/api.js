const BASE = '/api/v1'

async function request(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })

  // DELETE returns 204 No Content. There's no body, and res.json() would throw
  if (res.status === 204) return null

  const data = await res.json().catch(() => null)

  if (!res.ok) {
    const error = new Error(`Request failed: ${res.status}`)
    error.status = res.status
    error.errors = data?.errors ?? {}
    throw error
  }
  return data
}

/**
 * @typedef {Object} RecipeSummary
 * @property {number} id
 * @property {string} name
 * @property {number} plate_cost_cents
 * @property {string|null} food_cost_percent
 */

/** @returns {Promise<RecipeSummary[]>} */

export const getUnits = () => request('/units')

// Recipe endpoints
export const getRecipes = () => request('/recipes')
export const getRecipe = (id) => request(`/recipes/${id}`)
export const previewRecipe = (recipe, signal) =>
  request('/recipes/preview', { method: 'POST', body: recipe, signal })
export const updateRecipe = (id, recipe) =>
  request(`/recipes/${id}`, { method: 'PATCH', body: recipe })

// Ingredient endpoints
export const getIngredients = () => request('/ingredients')
export const createIngredient = (ingredient) =>
  request('/ingredients', { method: 'POST', body: ingredient })
export const deleteIngredient = (id) =>
  request(`/ingredients/${id}`, { method: 'DELETE' })
export const updateIngredient = (id, ingredient) => {
  return request(`/ingredients/${id}`, {
    method: 'PATCH',
    body: ingredient,
  })
}

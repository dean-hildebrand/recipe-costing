class Api::V1::IngredientsController < ApplicationController
  FIELDS = %i[id name purchase_quantity purchase_unit purchase_price_cents yield_percent].freeze

  before_action :set_ingredient, only: %i[show update destroy]

  def index
    # Unique index on [recipe_id, ingredient_id] means each line is a different recipe.
    counts = RecipeIngredient.group(:ingredient_id).count
    render json: Ingredient.order(:name).map { |ingredient|
      serialize(ingredient, recipes_count: counts.fetch(ingredient.id, 0))
    }
  end

  def show
    render json: serialize(@ingredient, recipes_count: @ingredient.recipe_ingredients.count)
  end

  def create
    ingredient = Ingredient.new(ingredient_params)

    if ingredient.save
      # A new ingredient can't be in a recipe yet.
      render json: serialize(ingredient, recipes_count: 0), status: :created
    else
      render_errors ingredient.errors
    end
  end

  def update
    if @ingredient.update(ingredient_params)
      render json: serialize(@ingredient, recipes_count: @ingredient.recipe_ingredients.count)
    else
      render_errors @ingredient.errors
    end
  end

  # restrict_with_error adds an error to :base when a recipe uses this ingredient,
  # so destroy returns false instead of hitting the ON DELETE RESTRICT foreign key.
  def destroy
    if @ingredient.destroy
      head :no_content
    else
      render_errors @ingredient.errors
    end
  end

  private

  def set_ingredient
    @ingredient = Ingredient.find(params[:id])
  end

  def ingredient_params
    params.expect(ingredient: %i[name purchase_quantity purchase_unit purchase_price_cents yield_percent])
  end

  def serialize(ingredient, recipes_count:)
    ingredient.as_json(only: FIELDS).merge("recipes_count" => recipes_count)
  end
end

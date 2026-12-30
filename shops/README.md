# Shops

Direct2Hub has four shops. Each has its own catalogue, cart, orders and order numbers.
Code that belongs to one shop lives in that shop's folder. Code all shops use is in `shared/`
or in the usual `components/` and `lib/` folders.

| Shop | Slug in the database | Home | Order number | Folder |
|---|---|---|---|---|
| Core | `d2h-core` | `/core` | `DCORE-…` | `core/` |
| Select | `d2h-select` | `/select` (`/` opens it) | `DSELECT-…` | `select/` |
| Dropship | `dropshopping` | `/dropship` | `DDROPSHIP-…` | `dropship/` and `select/` |
| Package | `ecom-package` | `/package` | `DPACKAGE-…` | `package/` |

The minimum order of each shop is `stores.min_order_value` in the database. The cart and the
checkout both read it.

## Where to look

**Pages** (addresses) are always in `app/(storefront)/`:

- Core: `core/`, `collections/[kind]/`, `under/[price]/`
- Select: `select/` (with `winning/`, `hot-selling/`, `under/[price]/`)
- Package: `package/` (with `find-my-size/`, `customise-your-box/`)
- Dropship: `dropship/` (Select's pages with Dropship's products, and `credits/`)
- All shops: `products/`, `category/`, `cart/`, `checkout/`, `orders/`, `account/`

**`shared/`**

- `slugs.ts`: the table of shops. Change a name, home or order prefix here.
- `current-shop.ts`: which shop this visitor is in, and who may see a closed shop.
- `profiles.ts`: the text on each shop's store page.
- `store-tabs.tsx`: the Core / Select / Package / Dropship tabs.
- `showcase-page.tsx`: the Winning and Hot Selling pages of Core and Select.

**`core/`**: banner shortcuts, offer popup, Winning / Hot Selling section, deal slider.

**`select/`**: price shortcuts, Winning and Hot Selling cards, slider.

**`dropship/`**: the credits bar and the "Buy credits" form.

Dropship sells every Select product. The database keeps a copy of each one
(`products.source_product_id`) and updates it whenever the Select product changes
(`internal.sync_dropship`), so products are only ever edited in Select. Dropship has its own margin.
Its prices are credits: 1 credit = ₹1, kept in the wallet, bought through Razorpay
(`lib/payments/razorpay.ts`). An order must be paid in full from the balance.

**`package/`**

- `home.tsx`: promise bar, tiles and product grid of the home page.
- `product-page.tsx`, `price-panel.tsx`: the product page and its price and options.
- `specs-and-questions.ts`: the specifications table and the questions under a product.
- `sizes-and-prices.ts`: box sizes, price per box, GST-included prices.
- `size-form.tsx`, `box-drawing.tsx`: Find my size.
- `custom-box.ts`, `custom-box-form.tsx`: Customise your box.
- `local-preview.ts`: shows the closed shop on localhost only.

## How buying works (the same for every shop)

1. **Add to cart**: `lib/buyer/cart-actions.ts`. The visitor moves to the product's shop, so the
   cart page shows what was added.
2. **Cart**: `app/(storefront)/cart/`. Shows one shop's items and links to the other shops' carts.
3. **Checkout**: `app/(storefront)/checkout/` and `lib/buyer/checkout-*.ts`. The database function
   `create_orders_from_cart` checks the prices and the minimum, then makes the order.
4. **Order number**: the database trigger `assign_order_reference` uses the shop's prefix and its
   own counter.
5. **After the order**: `app/(storefront)/orders/` for the buyer, `app/supplier/dashboard/orders/`
   for the team. The dashboard shows the shop picked in its store switcher.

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
- Dropship: `dropship/` (home and `credits/`)
- Product list and product page: `<shop>/products/` and `<shop>/products/[id]/`, all from
  `shops/shared/products-route.tsx` and `product-route.tsx`; plain `/products/…` goes on to the shop's own
- All shops: `products/` (its parts), `category/`, `cart/`, `checkout/`, `orders/`, `account/`

**`shared/`**

- `slugs.ts`: the table of shops. Change a name, home or order prefix here.
- `current-shop.ts`: which shop this visitor is in, and who may see a closed shop.
- `profiles.ts`: the text on each shop's store page.
- `store-tabs.tsx`: the Core / Select / Package / Dropship tabs.
- `showcase-page.tsx`: the Winning and Hot Selling pages of Core and Select.

**`core/`**: notice that the Surat warehouse is closing, banner shortcuts, offer popup, Winning / Hot Selling section, deal slider.

**`select/`**: price shortcuts, Winning and Hot Selling cards, slider.

**`dropship/`**: the home (`home.tsx`), its opening with the seller's credits and parcels
(`seller-panel.tsx`), the newest products with text to copy (`new-to-list.tsx`) and the recharge form.

Dropship is a shop of its own that starts with every Select product. The database keeps a copy of
each one (`products.source_product_id`). A copy can be edited in Dropship; that never changes Select.
What Dropship changed is listed in `products.own_fields` and stays; all other fields, the stock and
new products keep coming from Select (`internal.sync_dropship`). Dropship has no margin: buyers pay
the base price. Prices are credits, 1 credit = ₹1, a balance of their own
(`wallet_transactions.account = 'credits'`), recharged through Razorpay
(`lib/payments/razorpay.ts`), 500 to 10,000 at a time. An order must be paid in full from it.
The Direct2Hub wallet is for Core and Select only.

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

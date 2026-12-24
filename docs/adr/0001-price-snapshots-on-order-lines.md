# Price snapshots on Order Lines

An **Order Line** records the **Sale Price** of its **Product** at the moment the line is added instead of looking up the product's current price later. Prices change through `ChangePriceUseCase`, and an order must keep the price the customer agreed to when the product was added to it.

**Considered Options**: reading the live product price when computing totals (draft orders would silently reprice whenever the catalog changed); storing only the product reference (same problem, and past orders would break if a product is deleted).

**Consequences**: deleting a product does not invalidate orders that contain it; a draft order keeps the price from when its line was added even if the product's price changes before the order is placed.

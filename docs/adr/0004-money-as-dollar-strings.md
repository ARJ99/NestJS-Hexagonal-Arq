# Money as dollar strings (USD)

All monetary amounts are dollars with cents, represented as strings such as `"12.50"` in HTTP JSON and stored in `DECIMAL(10,2)` columns. `Money` is created with `Money.fromDollars("12.50")` and rendered with `toDollars()`; it keeps exact fixed-point arithmetic internally so the **Price Floor** comparison and the **Bulk Discount** rounding never drift, without floating-point dollar math.

**Considered Options**: integer cents with `*Cents` fields (exact, but every API client and reader has to convert to dollars by hand); JSON numbers with decimals (friendly, but IEEE-754 floats cannot represent most cent amounts exactly and need tolerance handling).

**Consequences**: money fields are named `costPrice`, `salePrice`, `unitPrice`, `lineAmount`, `subtotal`, `discount`, `total`; inputs accept `"12"`, `"12.5"` or `"12.50"` and responses always use two decimals. Adding a second currency later means extending `Money` with a currency, not just renaming fields.

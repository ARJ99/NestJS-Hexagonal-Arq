# Money as integer cents in a single currency (USD)

> **Superseded by** [0004 — Money as dollar strings](0004-money-as-dollar-strings.md).

All monetary amounts live in a `Money` value object as an integer number of US cents, and price fields are named `*Cents` in the domain, the database and HTTP. Floating-point dollars drift on repeated sums and percentage discounts; integer cents make the **Price Floor** comparison and the **Bulk Discount** rounding exact.

**Considered Options**: decimal dollar amounts held as numbers (needs float tolerances in the Price Floor and can lose a cent on discounts); a decimal library supporting many currencies (more machinery than a single-currency app needs).

**Consequences**: the HTTP API speaks cents (`costPriceCents`, `salePriceCents`); adding a second currency later means extending `Money` with a currency and conversions, not just renaming fields.

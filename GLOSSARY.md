# Catalog

A learning vehicle for hexagonal architecture in NestJS: a small product catalog and ordering app whose business rules live in a framework-independent domain layer.

## Language

### Catalog

**Product**:
A sellable item in the catalog, identified by an ID assigned when it is created. It has a **SKU**, a **Cost Price** and a **Sale Price**.
_Avoid_: item, article

**SKU**:
The business code that uniquely identifies a **Product** within the catalog.
_Avoid_: code, product code, reference

**Cost Price**:
What the business pays to acquire or produce a **Product**. Never shown to customers.

**Sale Price**:
What a customer pays for a **Product**. Always equal to or above the **Price Floor**.

**Price Floor**:
The invariant that a **Product**'s **Sale Price** may never drop below its **Cost Price**. Enforced by the domain, not by any outer layer.

### Orders

**Order**:
A customer's request to buy one or more **Products**, identified by an ID assigned when it is created. It has a **Customer Name**, **Order Lines**, an **Order Status**, a **Subtotal**, a **Discount** and a **Total**.
_Avoid_: cart, basket, purchase, transaction

**Customer Name**:
The name of the person an **Order** is placed for.
_Avoid_: customer, user, buyer, account

**Order Line**:
One **Product** on an **Order**, with its **Quantity** and its **Price Snapshot**. A **Product** appears on at most one **Order Line** per **Order**.
_Avoid_: item, row, entry

**Price Snapshot**:
The **Sale Price** of a **Product** at the moment it was added to an **Order**. Later changes to the **Product**'s **Sale Price** do not affect existing **Order Lines**.
_Avoid_: cached price, current price

**Line Amount**:
An **Order Line**'s **Price Snapshot** multiplied by its **Quantity**.
_Avoid_: line total, extended price

**Order Status**:
Where an **Order** is in its life cycle: **Draft**, **Placed** or **Cancelled**.

**Draft**:
The **Order Status** of an **Order** still being assembled; its **Order Lines** can be added or removed.
_Avoid_: open, pending, cart

**Placed**:
The **Order Status** of an **Order** the customer has confirmed; its **Order Lines** are fixed and it can only be cancelled.
_Avoid_: submitted, confirmed, pending

**Cancelled**:
The final **Order Status** of an **Order** that will not be fulfilled.
_Avoid_: deleted, void, closed

**Subtotal**:
The sum of an **Order**'s **Line Amounts**, before any **Discount**.
_Avoid_: total, gross

**Bulk Discount**:
The rule that an **Order** whose total **Quantity** is 10 or more receives a **Discount** of 5% of its **Subtotal**, rounded to the nearest cent.
_Avoid_: promotion, deal, offer

**Discount**:
The amount deducted from an **Order**'s **Subtotal** under the **Bulk Discount** rule.
_Avoid_: markdown, reduction, coupon

**Total**:
An **Order**'s **Subtotal** minus its **Discount**; what the customer pays.
_Avoid_: grand total, price, sum

### Shared

**Money**:
An amount in US dollars with two decimal places — the only currency in the system. Exchanged and stored as a dollar string such as `"12.50"`.
_Avoid_: amount, cash, value

**Quantity**:
A whole number of units of a **Product** on an **Order Line**, between 1 and 999.
_Avoid_: count, amount, qty

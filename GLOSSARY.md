# Catalog

A learning vehicle for hexagonal architecture in NestJS: a small product catalog whose business rules live in a framework-independent domain layer.

## Language

**Product**:
A sellable item in the catalog, identified by an ID assigned when it is created.
_Avoid_: item, article

**Cost Price**:
What the business pays to acquire or produce a **Product**. Never shown to customers.

**Sale Price**:
What a customer pays for a **Product**. Always equal to or above the **Price Floor**.

**Price Floor**:
The invariant that a **Product**'s **Sale Price** may never drop below its **Cost Price**. Enforced by the domain, not by any outer layer.

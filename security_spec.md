# Security Specification — सर्वज्ञ हॉटेल (Sarvagya Hotel)

## 1. Data Invariants
1. **Identity Integrity**: A customer order MUST bind `customerId == request.auth.uid` on creation, and `customerId` is immutable forever.
2. **Role Separation**: Customers cannot self-assign `role: 'admin'` or `role: 'kitchen'` during registration or profile updates, and cannot write to `/admins` or `/staff`.
3. **Price & Financial Integrity**: Customers cannot edit `menuItems`, `categories`, `coupons`, or `settings`, nor tamper with an existing order's `total`, `subtotal`, `tax`, or `paymentStatus` after creation.
4. **State Transition Integrity**: Customer updates on an order are restricted strictly to:
   - Cancelling an order ONLY while `orderStatus == 'placed'` (changing `orderStatus` to `'cancelled'` and `kitchenStatus` to `'completed'`).
   - Submitting `rating` and `feedback` ONLY when `orderStatus in ['served', 'completed']`.
   Once an order reaches `'completed'` or `'cancelled'`, non-admin writes are blocked (Terminal State Locking).
5. **PII Isolation**: User profiles (`/users/{userId}`) and customer orders (`/orders/{orderId}`) containing names/emails/phones are readable ONLY by the document owner, Admin, or Kitchen (for active order prep). List queries on `/orders` and `/users` enforce `resource.data` ownership or Admin/Kitchen verification.
6. **Path & Size Hardening**: All document IDs enforce `^[a-zA-Z0-9_\\-]+$` and `<= 128` chars. All string fields have strict `.size()` bounds and `items` array is bounded to `1 <= items.size() <= 30`.
7. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps MUST equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Admin Spoof**: `auth = { uid: 'attacker', token: { email: 'roshanawari62@gmail.com', email_verified: false } }` attempts to read `/users` or update `/menuItems` -> **PERMISSION_DENIED**.
2. **Self-Assigned Admin Role on Signup**: Customer creates `/users/cust1` with `{ role: 'admin', ... }` -> **PERMISSION_DENIED**.
3. **Role Escalation Update**: Customer updates `/users/cust1` to `{ role: 'kitchen' }` -> **PERMISSION_DENIED**.
4. **Shadow Ghost Field on Order**: Customer creates `/orders/ord1` with extra field `isFreeOverride: true` -> **PERMISSION_DENIED**.
5. **Identity Spoofing on Order**: Customer `cust1` creates `/orders/ord1` with `customerId: 'cust2'` -> **PERMISSION_DENIED**.
6. **Customer Price Tampering**: Customer attempts to update `/menuItems/paneer-masala` `price: 1` -> **PERMISSION_DENIED**.
7. **Customer Self-Accepting Order**: Customer updates `/orders/ord1` from `orderStatus: 'placed'` to `orderStatus: 'ready'` -> **PERMISSION_DENIED**.
8. **Terminal State Mutation**: Customer attempts to cancel `/orders/ord1` when `orderStatus == 'completed'` -> **PERMISSION_DENIED**.
9. **Cross-Customer PII Read**: `cust2` calls `get(/orders/ord_of_cust1)` or `get(/users/cust1)` -> **PERMISSION_DENIED**.
10. **Blanket Order List Scraping**: `cust2` runs unfiltered `list(/orders)` without `customerId == cust2` -> **PERMISSION_DENIED**.
11. **Resource Exhaustion / ID Poisoning**: Attacker writes `/orders/${'A'.repeat(500)}` or injects 50KB description -> **PERMISSION_DENIED**.
12. **Client-Forged Timestamp**: Customer creates `/orders/ord1` with backdated `createdAt` not equal to `request.time` -> **PERMISSION_DENIED**.

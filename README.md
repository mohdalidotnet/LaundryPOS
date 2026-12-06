# FreshFold POS

A separate, touch-first web app for **counter staff** and **drivers**. It uses the same Django API as the
main app (`/api`), the same logins and the same **Role screen rights**. It works on a POS terminal, a tablet
or a phone (and can be added to the home screen).

Every screen a role can open in the main app for day-to-day work is here; a screen shows only when the role
can view it (**Role screen rights**), and Add / Edit / Delete buttons follow the same rights.

| Screen | What it does | Rights |
|---|---|---|
| **New sale** | Items as small boxes (name, local name, rate; tap to add, − / + on the box) per service type, search, compact cart with +/−, customer search or quick add, link a collected pickup, delivery date, payment on the spot with a **Reference** box for card / UPI / bank / cheque, save and print the 80 mm receipt. One service type per order. | `/orders` add |
| **Order update** | *Edit items* on an order (until washing): the same screen loads the order's lines; change items, quantities, service and delivery date. Payments are kept. | `/orders` edit |
| **Orders** | Search, filters, status forward, collect (with reference), deliver at the counter or send with a driver, reprint. | `/orders`, `/deliveries` add |
| **Bookings** | Book a pickup (customer, date, time, address and landmark filled from the customer, notes); confirm, assign a driver and vehicle, cancel; status chips and date range. | `/bookings` |
| **Assign** | Open bookings: assign or reassign a driver and vehicle. | `/assign-drivers` edit |
| **Pickups** | Assigned pickups with call and map, *Picked up* (who handed over, date, time). | `/pickups` |
| **Deliveries** | To deliver (start, collect, delivered, failed) and all deliveries by status and date. | `/deliveries` |
| **Payments** | Collections by mode, with the reference; print a receipt, void. | `/collections` |
| **Customers** | List and form with building, street, landmark, P.O. box, address and **location** (device GPS or a pasted Google Maps link). | `/customers` |
| **Accounts** | Expense, payment and receipt entries (voucher no, receipt no, mode, reference). | `/accounts/expenses`, `/payments`, `/receipts` |
| **Suppliers** | Suppliers and supplier payments. | `/suppliers` |
| **Inventory** | Stock, purchases (new purchase with lines), issues to the wash floor, materials, stock ledger. | `/inventory` |
| **Fleet** | Vehicles and drivers. | `/vehicles`, `/drivers` |
| **Catalog** | Items, service types and the price list (read only; rates are changed in the main app). | `/catalog`, `/prices` |
| **Reports** | The PDF reports the role may run, with date presets and filters. | `/reports/<code>` |
| **Home** | Today's figures, production pipeline, recent orders, upcoming pickups. | `/dashboard` |

Drivers see Home, Pickups, Deliveries, Bookings (book a pickup for a customer), Orders, Payments, Customers,
Fleet and Reports, as their rights allow. Admin screens (tenants, branches, users, roles, rights) stay in the
main app. Other roles are told to use the main app.

Layout: phones get a top bar, four main tabs and a **More** page with every other screen; lists show as cards
and forms as bottom sheets. From 760 px wide (tablets, POS terminals) there is a side rail with every screen,
lists show as tables, and the item boxes and cart sit side by side.

"Use my location" needs HTTPS (or localhost); on a phone opening `http://<PC IP>:5174`, paste a Google Maps
link instead.

## Run

    run-pos.cmd                 (from the project folder; http://localhost:5174)
    run-pos.cmd production      (build + serve on http://localhost:4174)

The dev server listens on the network too, so a phone or tablet on the same Wi-Fi can open
`http://<this PC's IP>:5174`. Set `VITE_API_PROXY_TARGET` to use another backend than `http://127.0.0.1:8000`.
For hosting, `vercel.json` rewrites `/api` to the deployed backend, like the main frontend.

Receipts print from the browser's print dialog (choose the 80 mm receipt printer). Phones open the PDF so it
can be shared or printed from there.

`vite.config.ts` has a small guard for lucide-react installs that are missing icon files (seen on this
machine for the `git-*` icons); it does nothing on a complete install.

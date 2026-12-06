# Google Play — Data safety answers for LoadMaster

Checked against the app and server code (Nov 2026). Play Console → **Policy and programs → App content → Data safety → Manage**.
Keep these answers in line with the Privacy Policy at https://loadmasterg.com/privacy.html.

## 1. Data collection and security

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** — the app talks to `https://api.loadmasterg.com` and every third-party service over HTTPS |
| Which methods of account creation does your app support? | **Username, password, and other authentication** (mobile number + 4-digit PIN, Gmail OTP at registration) |
| Delete account URL | **https://loadmasterg.com/delete-account.html** |
| Can users request deletion of some or all of their data without deleting their account? (optional) | **Yes** — Admins can delete individual records (customers, trips, payments, photos…) in the app, or email info@loadmasterg.com |

## 2. Data types to tick

Tick exactly these. Leave everything else unticked (Health & fitness, Messages, Audio, Files & docs, Calendar, Web browsing, App info & performance, Installed apps, In-app search history, Videos, Race/ethnicity, Political/religious beliefs, Sexual orientation, Credit score).

- **Location:** Approximate location, Precise location
- **Personal info:** Name, Email address, User IDs, Address, Phone number, Other info
- **Financial info:** Payment info, Purchase history, Other financial info
- **Photos and videos:** Photos
- **Contacts:** Contacts
- **App activity:** Other user-generated content, Other actions
- **Device or other IDs:** Device or other IDs

## 3. Usage and handling for each data type

For every type: **Collected = Yes**, **Shared = No**, **Processed ephemerally = No**.

| Data type | Required / optional | Purposes to tick | What it is in LoadMaster |
|---|---|---|---|
| Name | Required | App functionality, Account management | Account holder name; names of customers, drivers, supervisors |
| Email address | Required | App functionality, Account management, Developer communications, Fraud prevention, security & compliance | Admin Gmail (registration OTP, Super Admin 2FA, account emails); business email |
| User IDs | Required | App functionality, Account management | Account ID created by the server |
| Address | Optional | App functionality | Business address, customer / site addresses |
| Phone number | Required | App functionality, Account management, Fraud prevention, security & compliance | Login number; customer / driver numbers; one free trial per number |
| Other info | Required | App functionality, Account management, Fraud prevention, security & compliance | Business name, business type, GSTIN (one free trial per business) |
| Payment info | Optional | App functionality | Business bank details printed on invoices (bank, account holder, account no., IFSC, branch). Card / UPI details are entered on Razorpay's page and never reach LoadMaster |
| Purchase history | Required | App functionality, Account management | Subscription plan, amount, date, Razorpay transaction ID |
| Other financial info | Required | App functionality | Customer payments, advances, expenses, ledgers, invoices, credit notes, driver UPI IDs |
| Approximate location | Optional | App functionality | — (covered by precise; app requests fine location) |
| Precise location | Optional | App functionality | "Use current location" / map pin for loading points, sites, customers (foreground only, saved with the record) |
| Photos | Optional | App functionality | Bill, weighbridge, proof-of-delivery, purchase and invoice-attachment photos; business logo |
| Contacts | Optional | App functionality | Only the one contact picked with the system contact picker (name + number) to fill a customer / driver |
| Other user-generated content | Required | App functionality | Trips, delivery challans, quotes, notes and other records users enter |
| Other actions | Required | Account management, Fraud prevention, security & compliance | Sign-in history (time and result of each sign-in) |
| Device or other IDs | Required | Account management, Fraud prevention, security & compliance | Random app-generated device ID + device label for trusted devices and session restore (not a hardware or advertising ID) |

### Why "Shared = No"

Google does not count data sent to a **service provider that processes it on your behalf** as sharing. LoadMaster only sends data to such providers:

- Razorpay: subscription payments (name, phone, email prefilled on the checkout)
- Brevo: OTP and account emails
- Google Maps Platform, BigDataCloud, OpenStreetMap Nominatim: maps and address lookup from coordinates
- APIserver.in: GSTIN verification
- gstinapi.in: e-way bills (generate, update, cancel, print)
- Cloud hosting provider

There are no advertising, analytics or crash-reporting SDKs in the app, and no data is sold.

## 4. Security practices

| Question | Answer |
|---|---|
| Data encrypted in transit | Yes |
| Users can request that data be deleted | Yes (in app: Settings → My Profile → Delete Account; web: delete-account URL above) |
| Committed to Play Families Policy | No (business app, not for children) |
| Independent security review | No |

## 5. After saving

1. Upload the updated `privacy.html` (and `delete-account.html`) to loadmasterg.com first, so the policy matches the form.
2. App content → **Privacy policy** must be `https://loadmasterg.com/privacy.html`.
3. Save the Data safety form → **Publishing overview → Send changes for review**.

## If the app changes

Update this sheet and the Privacy Policy together when you add a feature that sends new data (for example push notifications, analytics, crash reporting, background location, audio or video).

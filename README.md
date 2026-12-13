# Video Game Shop API

An e-commerce REST API for a video game shop that sells games and consoles. Built with Express, Node.js and PostgreSQL, and documented with Swagger. Built as a Codecademy Full-Stack portfolio project.

## Features

- User registration, login and logout with Passport (local strategy) and bcrypt-hashed passwords
- Session-based authentication with express-session
- Products split into games and consoles, with filters for console, genre and title
- Carts for guests and members; a guest cart merges into the member's cart at login
- Checkout that checks stock and creates the order in a single database transaction
- Order history and order status (Pending, Sent, Delivered)
- 404 catch-all and a central error handler
- Interactive API documentation with Swagger UI

## Tech stack

- Node.js and Express
- PostgreSQL with node-postgres (pg)
- Passport, passport-local, bcrypt and express-session
- dotenv
- swagger-ui-express and yamljs

## Project structure

```
rest-api/
├── config/       Passport setup
├── db/           Database connection (pg Pool)
├── docs/         openapi.yaml (Swagger documentation)
├── middleware/   Middleware such as requireLogin
├── routes/       auth.js, products.js, users.js, cart.js, orders.js
└── server.js     Entry point
```

## Getting started

### Prerequisites

- Node.js and npm
- PostgreSQL

### Installation

1. Clone the repository and move into the project folder:

   ```bash
   git clone git@github.com:optimissist/rest-api.git
   cd rest-api
   ```

2. Install the dependencies:

   ```bash
   npm install
   ```

3. Create a PostgreSQL database and its tables (see [Database schema](#database-schema)).

4. Create a `.env` file in the project root with these variables:

   ```
   PORT=4000
   SESSION_SECRET=your_session_secret
   DB_HOST=localhost
   DB_PORT=5432
   DB_USER=your_database_user
   DB_PASSWORD=your_database_password
   DB_NAME=your_database_name
   ```

5. Start the server:

   ```bash
   node server.js
   ```

   The server runs at `http://localhost:4000`.

## Database schema

### Tables

| Table | Columns | Notes |
| --- | --- | --- |
| `users` | `id`, `first_name`, `last_name`, `username`, `password`, `email_address`, `address` | `email_address` and `username` are unique |
| `consoles` | `id`, `type`, `name`, `price`, `stock` | `price` > 0, `stock` >= 0 |
| `genres` | `id`, `type` | `type` is unique |
| `characters` | `id`, `character` | `character` is unique |
| `games` | `id`, `title`, `stock`, `character_id`, `genre_id`, `console_specific`, `console_id`, `price` | `character_id` is optional; `title` + `console_id` is unique; `price` > 0, `stock` >= 0 |
| `cart` | `id`, `user_id`, `session_id` | Needs a `user_id` (member) or a `session_id` (guest); both are unique |
| `cart_items` | `id`, `quantity`, `cart_id`, `games_id`, `console_id` | Each row holds a game or a console, not both; `quantity` > 0 |
| `orders` | `id`, `user_id`, `date_created`, `status`, `total_price` | `date_created` defaults to the current date; `status` defaults to `Pending` |
| `order_items` | `id`, `quantity`, `price_per_item`, `order_id`, `games_id`, `console_id` | Each row holds a game or a console, not both; `price_per_item` saves the price at checkout |

Prices are `decimal(10,2)`.

### Relationships

- A user has at most one cart, and many orders.
- A cart has many cart items; an order has many order items.
- Each game belongs to a genre and a console, and optionally a main character.
- Cart items and order items each point to a game or a console.
- Deleting a user deletes their cart and orders. Deleting a cart deletes its items, and deleting an order deletes its items.

### Enums

| Enum | Values |
| --- | --- |
| `console_type` | Playstation, Nintendo, Xbox |
| `genre_type` | Horror, Comedy, Action, Adventure, Cozy |
| `main_character` | Mario, Kirby, Link, Aloy, Elli Williams, Nate Drake, Master Chief, Marcus Fenix |
| `status` | Pending, Sent, Delivered |

## API documentation

With the server running, open `http://localhost:4000/apiDocs` to see every route in Swagger UI and try them with **Try it out**.

## Endpoints

Routes marked 🔒 require a logged-in user.

### Auth

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | Register a new user |
| POST | `/auth/login` | Log in |
| POST | `/auth/logout` | Log out |

### Users 🔒

| Method | Path | Description |
| --- | --- | --- |
| GET | `/users` | Get all users |
| GET | `/users/{id}` | Get one user |
| PUT | `/users/{id}` | Update a user |
| DELETE | `/users/{id}` | Delete a user |

### Products

| Method | Path | Description |
| --- | --- | --- |
| GET | `/products` | Get all games and consoles |
| GET | `/products/games` | Get games (filters: `games_console`, `genre`, `game`) |
| POST | `/products/games` | Add a game |
| GET | `/products/games/{id}` | Get one game |
| PUT | `/products/games/{id}` | Update a game |
| DELETE | `/products/games/{id}` | Delete a game |
| GET | `/products/consoles` | Get consoles (filters: `type`, `name`) |
| POST | `/products/consoles` | Add a console |
| GET | `/products/consoles/{id}` | Get one console |
| PUT | `/products/consoles/{id}` | Update a console |
| DELETE | `/products/consoles/{id}` | Delete a console |

### Cart

| Method | Path | Description |
| --- | --- | --- |
| POST | `/cart` | Open a cart for the current visitor (guest or member) |
| GET | `/cart/{cartId}` | Get a cart with its items and total |
| DELETE | `/cart/{cartId}` | Delete a cart |
| POST | `/cart/{cartId}/items` | Add a game or console to the cart |
| PUT | `/cart/{cartId}/items/{itemId}` | Update an item's quantity |
| DELETE | `/cart/{cartId}/items/{itemId}` | Remove an item from the cart |
| POST | `/cart/{cartId}/checkout` 🔒 | Check out the cart and place an order |

### Orders 🔒

| Method | Path | Description |
| --- | --- | --- |
| GET | `/orders` | Get all orders for the logged-in user |
| GET | `/orders/{orderId}` | Get one order with its items |
| PUT | `/orders/{orderId}` | Update an order's status |
| DELETE | `/orders/{orderId}` | Cancel an order |
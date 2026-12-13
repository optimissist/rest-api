const express = require('express');
const app = express();
const session = require('express-session');
require('dotenv').config();
const passport = require('passport');
require('./config/passport.js');

const swaggerUi = require('swagger-ui-express');
const yaml = require('yamljs');
const storeSpec = yaml.load('./docs/openapi.yaml');

const authRouter = require('./routes/auth.js')
const productsRouter = require('./routes/products.js')
const userRouter = require('./routes/users.js');
const cartRouter = require('./routes/cart.js')
const orderRouter = require('./routes/orders.js')

app.use(express.json()); //express json middleware

app.use(session({
  secret: process.env.SESSION_SECRET, // Used to sign the session ID cookie. case sensitive
  resave: false, // if true Forces session to be saved back to the store even if unmodified -- false is standard
  saveUninitialized: false, // if true Forces an uninitialized (new but not modified) session to be saved -- false is standard
  cookie: { 
    maxAge: 86400000, // Cookie expiration time in milliseconds (e.g., 1 minute)
    httpOnly: true, // Mitigates XSS attacks by denying JavaScript access to the cookie
    secure: false,  // Set to true if running over HTTPS
    sameSite: 'lax' // Protects against CSRF attacks
  }
}));


app.use(passport.initialize()); //Sets up Passport for the app
app.use(passport.session()); //Enables **persistent logins** — attaches the logged-in user to the request from the session

 
app.use('/auth', authRouter);
app.use('/products', productsRouter);
app.use('/users', userRouter);
app.use('/cart', cartRouter);
app.use('/orders', orderRouter);

app.use('/apiDocs', swaggerUi.serve, swaggerUi.setup(storeSpec));
//swagger info shows up at /apiDocs

// Any request that didn't match a route above lands here.
app.use((req, res) => {
  res.status(404).json({ message: `No route for ${req.method} ${req.originalUrl}` });
});

// Error-handling middleware: Express knows it's the error handler because it takes FOUR arguments (err first). It runs whenever something calls next(err), like mergeGuestTab's catch, or when express.json() can't read a request body.
app.use((err, req, res, next) => {

  // Errors from Express itself (like bad JSON) carry their own status; anything else is treated as a server problem
  const status = err.status || 500;

  res.status(status).json({
    message: status === 500 ? 'Something went wrong on the server' : err.message,
  });
});

// designate which PORT the server will listen on
const PORT = process.env.PORT || 4001;

app.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`);
});

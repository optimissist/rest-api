const express = require('express');
const app = express();
const session = require('express-session');
require('dotenv').config();
const passport = require('passport');
require('./config/passport.js');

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

// designate which PORT the server will listen on
const PORT = process.env.PORT || 4001;

app.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`);
});

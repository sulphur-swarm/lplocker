import { render } from 'preact'
import { App } from './App.jsx'
import { discoverWallets, tryAutoReconnect } from './lib/wallet.js'
import './styles/global.css'

// Discover EIP-6963 wallets immediately
discoverWallets()

// Attempt silent auto-reconnect if previously connected
tryAutoReconnect()

render(<App />, document.getElementById('app'))

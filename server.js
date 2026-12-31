import dotenv from 'dotenv'
dotenv.config()

import path from 'path'
import { fileURLToPath } from 'url'
import Discord from 'discord.js'

// define __dirname
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
import { readFileSync, writeFileSync } from 'fs'
import express, { static as _static, urlencoded, json as _json } from 'express'
const app = express()
import fetch from 'node-fetch'

import {
  collection,
  datacord,
  getDocs,
  doc as _doc,
  setDoc,
} from './firebase.js'
import sneezeHook from './sneezeHook.js'
import requestPkg from 'request'
const { post } = requestPkg
import { join } from 'path'

// const discordBotkit = require('botkit-discord')
import './bot.js'

function sendMessage(message, hookname) {
  console.log('Sending message "' + message + '" to ' + hookname + ' webhook')
  if (message == null || message.lenght < 1) {
    return
  }

  if (hookname == 'MEDIA') {
    var id = process.env.MEDIA_ID
    var token = process.env.MEDIA_TOKEN
  } else if (hookname == 'GIF') {
    var id = process.env.GIF_ID
    var token = process.env.GIF_TOKEN
  } else if (hookname == 'TEST') {
    var id = process.env.TEST_ID
    var token = process.env.TEST_TOKEN
  } else if (hookname == 'TRISBOT') {
    var id = process.env.TBOT_ID
    var token = process.env.TBOT_TOKEN
  }

  const webhook = new Discord.WebhookClient({
    id: id,
    token: token,
  })

  webhook.send(message).catch((err) => {
    console.log(err)
  })
}

app.use(urlencoded({ extended: true }))
app.use(_json())

app.get('/wakeup', function (request, response) {
  response.send('Wakeup successful.')
  console.log(`Pinged at ${new Date()}`)
})
app.get('/notify', function (request, response) {
  // Send a message to the req
  var message = request.query.message
  var hook = request.query.hook
  sendMessage(message, hook)
  response.send('Message sent')
})
app.get('/local', function (request, response) {
  response.send(readFileSync(join(__dirname, 'local.json')))
})
app.get('/update', async function (request, response) {
  var field = request.query.field

  var fetchedData = JSON.parse(readFileSync(join(__dirname, 'local.json')))

  const docRef = collection(datacord, 'data')
  const docSnap = await getDocs(docRef)
  const doc = docSnap.docs.find((doc) => doc.id == field)
  const final = JSON.parse(doc.data().data)
  fetchedData[field] = final
  writeFileSync(join(__dirname, 'local.json'), JSON.stringify(fetchedData))
  response.send(`Updated '${field}'`)
})
app.get('/vote', function (request, response) {
  var title = request.query.title
  var description = request.query.description
  var color = request.query.color
  var id = request.query.id

  // Get 12 hours from now
  var date = new Date()
  date.setHours(date.getHours() + 12)

  var embed = {
    content: `New proposal \"${title}\"`,
    tts: false,
    components: [
      {
        type: 1,
        components: [
          {
            style: 3,
            label: `Accept`,
            custom_id: `accept`,
            disabled: false,
            type: 2,
          },
          {
            style: 4,
            label: `Reject`,
            custom_id: `review`,
            disabled: false,
            type: 2,
          },
        ],
      },
    ],
    embeds: [
      {
        type: 'rich',
        title: title,
        description: description,
        color: parseInt(color),
        timestamp: date.toISOString(),
        footer: {
          text: `Voting close`,
        },
        url: `https://transit-lumber.github.io/supedb/map.html?id=${id}`,
      },
    ],
  }

  sendMessage(embed, 'TEST')
  response.send('Message sent')
})
app.post('/test', function (req, res) {
  console.log(req.body)
  res.sendStatus(200)
})
app.get('/relay', async (req, res) => {
  // Take url, relay it's response in response
  const url = req.query.url
  const response = await fetch(decodeURIComponent(url))
  const data = await response.json()
  res.json(data)
})

// Check hooks every 1000 ms
setInterval(async () => {
  const hooks = await getData('hooks')

  // Filter out all that have expired
  const expired = hooks.filter((hook) => hook.expires <= new Date().getTime())

  expired.forEach((hook) => {
    try {
      const options = {
        url: hook.webhookUrl,
        method: 'POST',
        json: true,
        body: { expired: true },
      }

      post(options)
    } catch (error) {}
  })

  // Update hooks
  if (expired.length) {
    const active = hooks.filter((hook) => hook.expires > new Date().getTime())
    setData('hooks', active)
  }
}, 1000)

app.use('/api/v1/', sneezeHook)

async function getData(field) {
  // Get the data from local.json or from firebase if it's not there (and save it to local.json)
  var fetchedData = JSON.parse(readFileSync(join(__dirname, 'local.json')))
  if (fetchedData[field] == null) {
    const docRef = collection(datacord, 'data')
    const docSnap = await getDocs(docRef)
    const doc = docSnap.docs.find((doc) => doc.id == field)
    const final = JSON.parse(doc.data().data)
    fetchedData[field] = final
    writeFileSync(join(__dirname, 'local.json'), JSON.stringify(fetchedData))
    return final
  } else {
    return fetchedData[field]
  }
}

function setData(field, data) {
  // Update the firebase data and local.json
  const docRef = collection(datacord, 'data')
  const docSnap = _doc(docRef, field)
  setDoc(docSnap, { data: JSON.stringify(data) })
  var fetchedData = JSON.parse(readFileSync(join(__dirname, 'local.json')))
  fetchedData[field] = data
  writeFileSync(join(__dirname, 'local.json'), JSON.stringify(fetchedData))
}

export default app

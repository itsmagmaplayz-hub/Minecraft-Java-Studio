const { app, BrowserWindow } = require("electron");

app.whenReady().then(()=>{
    new BrowserWindow({
        width: 1200,
        height: 900,
        icon: __dirname + "/assets/icon.ico",
        webPreferences: {
            nodeIntegration: true
        }
    }).loadFile("index.html")
});
pragma ComponentBehavior: Bound

import QtQuick
import Quickshell
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "poker.js" as Poker
import "strings.js" as Strings

Item {
  id: root

  property var shell: null
  property var manifest: null
  property bool closingFromHost: false
  readonly property bool opened: gameWindow.visible

  // La partida vive solo aquí: el shell destruye el panel al cerrarlo.
  property var game: null
  // Copia de la partida para dibujar; se renueva entera tras cada acción.
  property var table: null
  property int raiseTo: 0
  property bool guideOpen: false
  property string language: "en"
  readonly property bool playing: table !== null
  readonly property bool over: playing && table.phase === "over"
  readonly property var names: [root.t("you"), "Prudencia", "Dinamita", "Ramiro"]
  readonly property color fg: Commons.Color.foreground

  function t(key) { return Strings.t(language, key) }

  // Idioma guardado: lo manda el ícono; si se abre de otra forma, se busca en la barra.
  function savedLanguage(payloadJson) {
    try {
      var payload = JSON.parse(payloadJson || "{}")
      if (payload && payload.language) return Strings.language(String(payload.language)).code
    } catch (error) {}
    var layout = shell && shell.barConfig && shell.barConfig.layout ? shell.barConfig.layout : ({})
    for (var section in layout) {
      var entries = layout[section] || []
      for (var i = 0; i < entries.length; i++)
        if (entries[i] && entries[i].id === "io.github.pabloearangom.poker" && entries[i].language)
          return Strings.language(String(entries[i].language)).code
    }
    return "en"
  }

  // Es lo único que se guarda, en la entrada del propio plugin en shell.json.
  function chooseLanguage(code) {
    language = code
    if (shell && typeof shell.updateEntryInline === "function")
      shell.updateEntryInline("io.github.pabloearangom.poker", { language: code })
  }

  function open(payloadJson) {
    closingFromHost = false
    language = savedLanguage(payloadJson)
    gameWindow.visible = true
    keys.forceActiveFocus()
  }

  function close() {
    closingFromHost = true
    ticker.stop()
    gameWindow.visible = false
    game = null
    table = null
    guideOpen = false
    closingFromHost = false
  }

  function requestClose() {
    if (shell && typeof shell.hide === "function") shell.hide("io.github.pabloearangom.poker")
    else close()
  }

  function refresh() {
    table = Poker.view(game)
    if (table.canRaise) raiseTo = table.minTo
    ticker.stop()
    if (table.phase !== "over" && !table.myTurn) ticker.start()
  }

  function begin(amount) {
    game = Poker.newGame(amount)
    next()
  }

  function next() {
    if (table && !over) return
    if (table && table.broke) Poker.recharge(game)
    Poker.startHand(game)
    refresh()
    keys.forceActiveFocus()
  }

  function play(type) {
    if (!playing || !table.myTurn) return
    if (type === "raise" && !table.canRaise) return
    if (Poker.act(game, type, raiseTo)) refresh()
    keys.forceActiveFocus()
  }

  function setRaise(value) {
    if (playing && table.canRaise)
      raiseTo = Math.max(table.minTo, Math.min(table.maxTo, Math.round(value)))
  }

  function raisePot(fraction) {
    setRaise(table.currentBet + (table.pot + table.toCall) * fraction)
  }

  function num(value) { return Strings.number(language, value) }

  function handName(category) { return category < 0 ? "" : root.t("hand." + category) }

  function resultText() {
    if (!over || !table.result) return ""
    return table.result.winners.map(function(w) {
      var hand = root.handName(w.hand)
      if (w.seat === 0)
        return hand ? root.t("win.youHand").arg(root.num(w.amount)).arg(hand) : root.t("win.you").arg(root.num(w.amount))
      return hand ? root.t("win.botHand").arg(root.names[w.seat]).arg(root.num(w.amount)).arg(hand)
        : root.t("win.bot").arg(root.names[w.seat]).arg(root.num(w.amount))
    }).join("\n")
  }

  // Bots y reparto, un paso cada vez. Solo corre cuando no te toca a ti.
  Timer {
    id: ticker
    interval: root.table && root.table.watching ? 350 : 700
    onTriggered: {
      Poker.tick(root.game)
      root.refresh()
    }
  }

  component Label: Text {
    textFormat: Text.PlainText
    color: root.fg
    font.family: Style.font.family
    font.pixelSize: Style.font.heading
  }

  component Seat: Rectangle {
    id: seat
    property int index: 0
    property real cardSize: 48
    readonly property var info: root.table ? root.table.seats[index] : null
    readonly property string action: {
      if (!info) return ""
      if (info.turn) return index === 0 ? root.t("turn.you") : root.t("act.thinking")
      return info.last ? root.t("act." + info.last.type).replace("%1", root.num(info.last.amount)) : ""
    }

    width: 250
    height: content.implicitHeight + 20
    radius: Style.cornerRadius
    color: Util.alpha(root.fg, info && info.turn ? 0.12 : 0.05)
    border.width: info && (info.turn || info.won) ? 2 : 1
    border.color: info && (info.turn || info.won) ? Commons.Color.accent : Util.alpha(root.fg, 0.2)
    opacity: info && info.folded ? 0.45 : 1

    Column {
      id: content
      anchors.centerIn: parent
      spacing: 6

      Label {
        anchors.horizontalCenter: parent.horizontalCenter
        text: root.names[seat.index] + (seat.info && seat.info.dealer ? " · " + root.t("dealer") : "")
        font.bold: true
      }
      Label {
        visible: seat.index > 0
        anchors.horizontalCenter: parent.horizontalCenter
        text: seat.info && seat.info.profile ? root.t("style." + seat.info.profile) : ""
        font.pixelSize: Style.font.body
        opacity: 0.7
      }
      Row {
        anchors.horizontalCenter: parent.horizontalCenter
        spacing: 6
        Repeater {
          model: 2
          PlayingCard {
            required property int index
            size: seat.cardSize
            card: seat.info ? seat.info.cards[index] : -2
          }
        }
      }
      Label {
        anchors.horizontalCenter: parent.horizontalCenter
        text: seat.info && seat.info.hand >= 0 ? root.handName(seat.info.hand) : " "
        color: Commons.Color.accent
      }
      Label {
        anchors.horizontalCenter: parent.horizontalCenter
        text: seat.action || " "
        font.pixelSize: Style.font.title
      }
    }
  }

  FloatingWindow {
    id: gameWindow
    title: root.t("title")
    implicitWidth: 900
    implicitHeight: 760
    minimumSize: Qt.size(540, 456)
    visible: false
    color: Commons.Color.background
    onVisibleChanged: if (!visible && !root.closingFromHost) root.requestClose()

    FocusScope {
      id: keys
      anchors.fill: parent
      focus: true

      Keys.onPressed: function(event) {
        event.accepted = true
        var enter = event.key === Qt.Key_Return || event.key === Qt.Key_Enter
        if (event.isAutoRepeat && event.key !== Qt.Key_Left && event.key !== Qt.Key_Right) return
        if (event.key === Qt.Key_J) { root.guideOpen = !root.guideOpen; return }
        // Con la guía abierta no se juega por accidente.
        if (root.guideOpen) { if (event.key === Qt.Key_Escape || enter) root.guideOpen = false; return }
        if (!root.playing) { if (enter) setup.start(); else event.accepted = false }
        else if (enter) root.next()
        else if (event.key === Qt.Key_F) root.play("fold")
        else if (event.key === Qt.Key_C) root.play("call")
        else if (event.key === Qt.Key_R) root.play("raise")
        else if (event.key === Qt.Key_Left) root.setRaise(root.raiseTo - root.table.bb)
        else if (event.key === Qt.Key_Right) root.setRaise(root.raiseTo + root.table.bb)
        else event.accepted = false
      }

      // Lienzo de tamaño fijo que se escala con la ventana.
      Item {
        id: canvas
        width: 860
        height: 740
        anchors.centerIn: parent
        scale: Math.min(keys.width / 880, keys.height / 756, 1.5)

        Column {
          id: setup
          visible: !root.playing
          anchors.centerIn: parent
          spacing: 24

          function start() {
            // Quitar el foco del campo confirma lo que se haya escrito.
            canvas.forceActiveFocus()
            root.begin(amount.field.value)
          }

          Row {
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 8
            Repeater {
              model: [50, 45, 40, 35]
              PlayingCard { required property int modelData; card: modelData; size: 60 }
            }
          }
          Label {
            anchors.horizontalCenter: parent.horizontalCenter
            text: root.t("title")
            font.pixelSize: Style.font.displayLarge
            font.bold: true
          }
          Label {
            anchors.horizontalCenter: parent.horizontalCenter
            text: root.t("setup.question")
          }
          Row {
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 10
            Repeater {
              model: [500, 1000, 5000]
              Button {
                required property int modelData
                bordered: true
                selected: amount.field.value === modelData
                fontSize: Style.font.heading
                text: root.num(modelData)
                onClicked: amount.field.value = modelData
              }
            }
            NumberField {
              id: amount
              from: 100
              to: 1000000
              stepSize: 100
              value: 1000
              fontSize: Style.font.heading
              fieldWidth: 160
              field.locale: Qt.locale(Strings.language(root.language).locale)
              anchors.verticalCenter: parent.verticalCenter
            }
          }
          Button {
            anchors.horizontalCenter: parent.horizontalCenter
            bordered: true
            selected: true
            fontSize: Style.font.heading
            horizontalPadding: 40
            verticalPadding: 10
            text: root.t("setup.play")
            onClicked: setup.start()
          }
          Button {
            anchors.horizontalCenter: parent.horizontalCenter
            bordered: true
            text: root.t("guide.button")
            onClicked: root.guideOpen = true
          }
          Row {
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 8
            Label {
              anchors.verticalCenter: parent.verticalCenter
              text: root.t("language") + ":"
              font.pixelSize: Style.font.body
              opacity: 0.7
            }
            Repeater {
              model: Strings.LANGUAGES
              Button {
                required property var modelData
                bordered: true
                selected: root.language === modelData.code
                text: modelData.name
                onClicked: root.chooseLanguage(modelData.code)
              }
            }
          }
          Label {
            anchors.horizontalCenter: parent.horizontalCenter
            text: root.t("setup.note")
            font.pixelSize: Style.font.body
            opacity: 0.7
          }
        }

        Item {
          visible: root.playing
          anchors.fill: parent

          Row {
            id: stats
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 28
            Label { text: root.playing ? root.t("stats.balance").arg(root.num(root.table.stack)) : ""; font.bold: true }
            Label {
              readonly property int profit: root.playing ? root.table.profit : 0
              text: root.t(profit < 0 ? "stats.loss" : "stats.profit").arg((profit > 0 ? "+" : "") + root.num(profit))
              color: profit < 0 ? Commons.Color.urgent : (profit > 0 ? Commons.Color.accent : root.fg)
              font.bold: true
            }
            Label { text: root.playing ? root.t("stats.hands").arg(root.num(root.table.hands)) : "" }
            Label { text: root.playing ? root.t("stats.blinds").arg(root.num(root.table.sb)).arg(root.num(root.table.bb)) : ""; opacity: 0.7 }
            Label {
              visible: root.playing && root.table.recharges > 0
              text: root.playing ? root.t("stats.recharges").arg(root.num(root.table.recharges)) : ""
              opacity: 0.7
            }
          }

          Row {
            id: bots
            anchors.top: stats.bottom
            anchors.topMargin: 18
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 24
            Repeater {
              model: 3
              Seat { required property int modelData; index: modelData + 1 }
            }
          }

          Item {
            anchors.top: bots.bottom
            anchors.bottom: me.top
            anchors.left: parent.left
            anchors.right: parent.right
            Column {
              anchors.centerIn: parent
              spacing: 10
              Label {
                anchors.horizontalCenter: parent.horizontalCenter
                text: root.playing ? root.t("pot").arg(root.num(root.table.pot)) : ""
                font.pixelSize: Style.font.display
                font.bold: true
              }
              Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 8
                Repeater {
                  model: 5
                  PlayingCard {
                    required property int index
                    size: 58
                    card: root.playing && index < root.table.board.length ? root.table.board[index] : -2
                  }
                }
              }
            }
          }

          Seat {
            id: me
            index: 0
            cardSize: 62
            width: 300
            anchors.bottom: controls.top
            anchors.bottomMargin: 14
            anchors.horizontalCenter: parent.horizontalCenter
          }

          Button {
            anchors.right: parent.right
            anchors.bottom: me.bottom
            bordered: true
            fontSize: Style.font.title
            text: root.t("guide.button")
            onClicked: root.guideOpen = true
          }

          Item {
            id: controls
            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
            height: 104

            Column {
              visible: root.playing && root.table.myTurn
              anchors.centerIn: parent
              spacing: 12

              Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 12
                Button {
                  bordered: true
                  fontSize: Style.font.heading
                  horizontalPadding: 18
                  verticalPadding: 10
                  text: root.t("btn.fold")
                  onClicked: root.play("fold")
                }
                Button {
                  bordered: true
                  fontSize: Style.font.heading
                  horizontalPadding: 18
                  verticalPadding: 10
                  text: !root.playing || root.table.toCall === 0 ? root.t("btn.check")
                    : root.t("btn.call").arg(root.num(root.table.toCall))
                  onClicked: root.play("call")
                }
                Button {
                  visible: root.playing && root.table.canRaise
                  bordered: true
                  selected: true
                  fontSize: Style.font.heading
                  horizontalPadding: 18
                  verticalPadding: 10
                  text: !root.playing ? "" : root.t(root.raiseTo >= root.table.maxTo ? "btn.allin"
                    : (root.table.currentBet === 0 ? "btn.bet" : "btn.raise")).arg(root.num(root.raiseTo))
                  onClicked: root.play("raise")
                }
              }

              Row {
                visible: root.playing && root.table.canRaise
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 10
                PanelSlider {
                  anchors.verticalCenter: parent.verticalCenter
                  width: 340
                  height: 30
                  integer: true
                  minimum: root.playing ? root.table.minTo : 0
                  maximum: root.playing ? root.table.maxTo : 1
                  step: root.playing ? root.table.bb : 1
                  value: root.raiseTo
                  trackColor: Util.alpha(root.fg, 0.2)
                  fillColor: Commons.Color.accent
                  onMoved: function(value) { root.setRaise(value) }
                }
                Button { bordered: true; text: root.t("btn.half"); onClicked: root.raisePot(0.5) }
                Button { bordered: true; text: root.t("btn.pot"); onClicked: root.raisePot(1) }
                Button { bordered: true; text: root.t("btn.all"); onClicked: root.setRaise(root.table.maxTo) }
              }
            }

            Column {
              visible: root.over
              anchors.centerIn: parent
              spacing: 12
              Label {
                anchors.horizontalCenter: parent.horizontalCenter
                horizontalAlignment: Text.AlignHCenter
                text: root.resultText()
                color: Commons.Color.accent
                font.bold: true
              }
              Button {
                anchors.horizontalCenter: parent.horizontalCenter
                bordered: true
                selected: true
                fontSize: Style.font.heading
                horizontalPadding: 18
                verticalPadding: 10
                text: root.playing && root.table.broke ? root.t("btn.recharge").arg(root.num(root.table.start))
                  : root.t("btn.next")
                onClicked: root.next()
              }
            }

            Label {
              visible: root.playing && !root.over && root.table.watching
              anchors.centerIn: parent
              text: root.t("watching")
              opacity: 0.7
            }
          }
        }

        HandGuide {
          visible: root.guideOpen
          anchors.fill: parent
          language: root.language
          current: root.playing ? root.table.seats[0].hand : -1
          onCloseRequested: root.guideOpen = false
        }
      }
    }
  }
}

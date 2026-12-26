import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "strings.js" as Strings

// Tabla de jugadas, de la mejor a la peor. `current` resalta la tuya (-1: ninguna).
Rectangle {
  id: root
  property int current: -1
  property string language: "en"
  signal closeRequested()

  // Por categoría del motor (0 carta alta … 9 escalera real). Las primeras
  // `used` cartas forman la jugada; el resto solo acompaña.
  readonly property var examples: [
    { cards: "As Jh 8d 5c 3s", used: 1 },
    { cards: "Ks Kh 9d 6c 2s", used: 2 },
    { cards: "Qs Qd 7h 7c Ks", used: 4 },
    { cards: "8s 8h 8d Kc 4s", used: 3 },
    { cards: "5s 6h 7d 8c 9s", used: 5 },
    { cards: "Ah Jh 8h 6h 2h", used: 5 },
    { cards: "Js Jh Jd 4c 4s", used: 5 },
    { cards: "9s 9h 9d 9c Ks", used: 4 },
    { cards: "5c 6c 7c 8c 9c", used: 5 },
    { cards: "Th Jh Qh Kh Ah", used: 5 }
  ]

  function cardOf(text) {
    return "23456789TJQKA".indexOf(text[0]) * 4 + "shdc".indexOf(text[1])
  }

  color: Commons.Color.background

  // Que los clics no lleguen a la mesa de debajo.
  MouseArea { anchors.fill: parent; hoverEnabled: true }

  component Label: Text {
    textFormat: Text.PlainText
    color: Commons.Color.foreground
    font.family: Style.font.family
    font.pixelSize: Style.font.heading
  }

  Column {
    anchors.centerIn: parent
    spacing: 4

    Label {
      anchors.horizontalCenter: parent.horizontalCenter
      text: Strings.t(root.language, "guide.title")
      font.pixelSize: Style.font.display
      font.bold: true
      bottomPadding: 6
    }

    Repeater {
      model: 10
      Rectangle {
        id: row
        required property int index
        readonly property int category: 9 - index
        readonly property var example: root.examples[category]
        readonly property bool mine: category === root.current

        width: 820
        height: 54
        radius: Style.cornerRadius
        color: Util.alpha(Commons.Color.foreground, mine ? 0.16 : 0.05)
        border.width: mine ? 2 : 0
        border.color: Commons.Color.accent

        Label {
          id: position
          anchors.verticalCenter: parent.verticalCenter
          width: 44
          horizontalAlignment: Text.AlignRight
          text: String(row.index + 1)
          opacity: 0.6
        }
        Row {
          id: hand
          anchors.verticalCenter: parent.verticalCenter
          anchors.left: position.right
          anchors.leftMargin: 16
          spacing: 4
          Repeater {
            model: row.example.cards.split(" ")
            PlayingCard {
              required property int index
              required property string modelData
              size: 33
              card: root.cardOf(modelData)
              opacity: index < row.example.used ? 1 : 0.3
            }
          }
        }
        Column {
          anchors.verticalCenter: parent.verticalCenter
          anchors.left: hand.right
          anchors.leftMargin: 22
          Label {
            text: Strings.t(root.language, "hand." + row.category) + (row.mine ? " · " + Strings.t(root.language, "guide.now") : "")
            color: row.mine ? Commons.Color.accent : Commons.Color.foreground
            font.bold: true
          }
          Label {
            text: Strings.t(root.language, "guide." + row.category)
            font.pixelSize: Style.font.body
            opacity: 0.75
          }
        }
      }
    }

    Label {
      anchors.horizontalCenter: parent.horizontalCenter
      topPadding: 6
      bottomPadding: 6
      text: Strings.t(root.language, "guide.note")
      font.pixelSize: Style.font.body
      opacity: 0.75
    }
    Button {
      anchors.horizontalCenter: parent.horizontalCenter
      bordered: true
      selected: true
      fontSize: Style.font.heading
      text: Strings.t(root.language, "guide.close")
      onClicked: root.closeRequested()
    }
  }
}

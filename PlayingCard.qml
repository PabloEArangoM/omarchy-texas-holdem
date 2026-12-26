import QtQuick
import qs.Commons
import qs.Commons as Commons

// Una carta. `card` es 0..51, -1 boca abajo, -2 hueco vacío.
Rectangle {
  id: root
  property int card: -2
  property real size: 48
  readonly property bool face: card >= 0
  // Colores fijos: los palos deben distinguirse igual en cualquier tema.
  readonly property color ink: (card & 3) === 1 || (card & 3) === 2 ? "#c62828" : "#1c1c22"

  width: size
  height: Math.round(size * 1.4)
  radius: Math.round(size * 0.12)
  color: face ? "#f6f4ee" : (card === -1 ? Commons.Color.accent : "transparent")
  border.width: 1
  border.color: Util.alpha(Commons.Color.foreground, card === -2 ? 0.2 : 0.4)

  Rectangle {
    visible: root.card === -1
    anchors.fill: parent
    anchors.margins: Math.round(root.size * 0.1)
    radius: root.radius * 0.6
    color: Util.alpha(Commons.Color.background, 0.35)
  }

  Column {
    visible: root.face
    anchors.centerIn: parent
    spacing: -Math.round(root.size * 0.08)
    Text {
      anchors.horizontalCenter: parent.horizontalCenter
      textFormat: Text.PlainText
      text: root.face ? ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][root.card >> 2] : ""
      color: root.ink
      font.family: Style.font.family
      font.pixelSize: Math.round(root.size * 0.5)
      font.bold: true
    }
    Text {
      anchors.horizontalCenter: parent.horizontalCenter
      textFormat: Text.PlainText
      text: root.face ? ["󰣑", "󰣐", "󰣏", "󰣎"][root.card & 3] : ""
      color: root.ink
      font.family: Style.font.family
      font.pixelSize: Math.round(root.size * 0.5)
    }
  }
}

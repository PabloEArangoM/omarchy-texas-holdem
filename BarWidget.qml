import QtQuick
import qs.Ui
import "strings.js" as Strings

BarWidget {
  id: root
  moduleName: "io.github.pabloearangom.poker"
  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: "󱢯"
    tooltipText: Strings.t(root.setting("language", "en"), "tooltip")
    onPressed: function(mouseButton) {
      var shell = root.bar ? root.bar.shell : null
      if (mouseButton === Qt.LeftButton && shell) shell.toggle(root.moduleName, JSON.stringify({ language: root.setting("language", "en") }))
    }
  }
}

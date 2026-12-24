sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/Fragment",
    "sap/ui/model/json/JSONModel"
], (Controller, Fragment, JSONModel) => {
    "use strict";

    return Controller.extend("pickreplinishment.controller.View1", {
        onInit() {
            this._lines = [];
            this._scannedHUs = [];
            this._messageTimer = null;

            this._model = new JSONModel({
                screen: "scan",
                pickHU: "",
                sourceBin: "",
                warehouse: "",
                selected: [],
                sqty: 0,
                pqty: 0,
                history: [],
                pickItems: [],
                eanItems: [],
                message: { type: "Information", text: "" }
            });
            this.getView().setModel(this._model, "view");
            this._loadMockData();
            this._info();
        },

        /* ---------- helpers ---------- */

        // Mock responses of the two OData entities (see schema/schema.xml), until the service is available.
        _loadMockData() {
            const fnLoad = (sFile) => new JSONModel(sap.ui.require.toUrl("pickreplinishment/model/" + sFile));
            this.getView().setModel(fnLoad("mock-pick-replnset.json"), "pickRepln");
            this.getView().setModel(fnLoad("mock-pick-ean-valset.json"), "eanVal");
        },

        _text(sKey, aArgs) {
            return this.getOwnerComponent().getModel("i18n").getResourceBundle().getText(sKey, aArgs);
        },

        _setMessage(sType, sKey, aArgs) {
            clearTimeout(this._messageTimer);
            this._model.setProperty("/message", { type: sType, text: this._text(sKey, aArgs) });
        },
        _info(sKey = "msgReady", aArgs) { this._setMessage("Information", sKey, aArgs); },
        _error(sKey, aArgs) { this._setMessage("Error", sKey, aArgs); },
        _warn(sKey, aArgs) { this._setMessage("Warning", sKey, aArgs); },
        _success(sKey, aArgs) {
            this._setMessage("Success", sKey, aArgs);
            this._messageTimer = setTimeout(() => this._info(), 3000);
        },

        _focus(sId) {
            setTimeout(() => this.byId(sId)?.focus(), 150);
        },

        // Copies the tasks, so that posting does not change the mock data. OData sends Qty as a string.
        _getTasks(sPickHU) {
            return this.getView().getModel("pickRepln").getData()
                .filter((oTask) => oTask.Pickhu === sPickHU)
                .map((oTask) => ({ ...oTask, Qty: parseFloat(oTask.Qty) }));
        },

        _openLines() {
            return this._lines.filter((oLine) => oLine.Qty > 0);
        },

        _selectLine(oLine) {
            this._scannedHUs = [];
            this._model.setProperty("/history", []);
            this._model.setProperty("/selected", [{ ...oLine }]);
            this._model.setProperty("/sqty", 0);
            this._model.setProperty("/pqty", oLine.Qty);
        },

        _resetSelection() {
            this._scannedHUs = [];
            this._model.setProperty("/selected", []);
            this._model.setProperty("/sqty", 0);
            this._model.setProperty("/pqty", 0);
            this._model.setProperty("/history", []);
            ["eanInput", "destHUInput", "destBinInput"].forEach((sId) => this.byId(sId).setValue(""));
        },

        _getSelected() {
            return this._model.getProperty("/selected/0");
        },

        _openDialog(sName, sFragment) {
            this._dialogs = this._dialogs || {};
            if (!this._dialogs[sName]) {
                this._dialogs[sName] = Fragment.load({
                    id: this.getView().getId(),
                    name: "pickreplinishment.view.fragments." + sFragment,
                    controller: this
                }).then((oDialog) => {
                    this.getView().addDependent(oDialog);
                    return oDialog;
                });
            }
            return this._dialogs[sName].then((oDialog) => {
                oDialog.open();
                return oDialog;
            });
        },

        // A closing dialog returns the focus to where it was, so sFocusId is only focused after that.
        _closeDialog(sName, sFocusId) {
            this._dialogs?.[sName]?.then((oDialog) => {
                if (sFocusId) {
                    oDialog.attachEventOnce("afterClose", () => this.byId(sFocusId).focus());
                }
                oDialog.close();
            });
        },

        /* ---------- screen 1 ---------- */

        onAnyInput() {
            if (this._model.getProperty("/message/type") !== "Information") {
                this._info();
            }
        },

        onPickHUSubmit(oEvent) {
            const oInput = oEvent.getSource();
            const sPickHU = oInput.getValue().trim();
            const aTasks = this._getTasks(sPickHU);
            if (!aTasks.length) { return this._error("msgInvalidPickHU"); }

            // Status "C" is assumed to mean completed, to be confirmed with the ABAP team.
            const aOpenTasks = aTasks.filter((oTask) => oTask.Status !== "C");
            if (!aOpenTasks.length) { return this._error("msgNoOpenTasks"); }

            this._lines = aOpenTasks;
            this._model.setProperty("/pickHU", sPickHU);
            this._model.setProperty("/sourceBin", this._lines[0].Sbin);
            this._model.setProperty("/warehouse", this._lines[0].Lgnum);
            this._model.setProperty("/screen", "replenish");
            oInput.setValue("");
            this._info();
            this._focus("eanInput");
        },

        /* ---------- screen 2: line selection ---------- */

        onOpenPickItems() {
            this._model.setProperty("/pickItems", this._openLines());
            this._openDialog("pick", "PickItemsDialog");
        },

        onPickItemSelected(oEvent) {
            const oLine = oEvent.getParameter("listItem").getBindingContext("view").getObject();
            this._selectLine(oLine);
            this._closeDialog("pick", "destHUInput");
        },

        onClosePickItems() {
            this._closeDialog("pick");
        },

        onEANSubmit(oEvent) {
            const oInput = oEvent.getSource();
            const sEAN = oInput.getValue().trim();
            const aMatches = this._openLines().filter((oLine) => oLine.Ean === sEAN);
            oInput.setValue("");

            if (!sEAN || aMatches.length === 0) {
                return this._error("msgInvalidEAN");
            }
            if (aMatches.length === 1) {
                this._selectLine(aMatches[0]);
                return this._focus("destHUInput");
            }
            this._model.setProperty("/eanItems", aMatches);
            this._openDialog("ean", "EanItemsDialog");
        },

        onEanItemSelected(oEvent) {
            const oLine = oEvent.getParameter("listItem").getBindingContext("view").getObject();
            this._selectLine(oLine);
            this._closeDialog("ean", "destHUInput");
        },

        onCloseEanItems() {
            this._closeDialog("ean");
        },

        /* ---------- screen 2: quantities and scans ---------- */

        onPQtyChange(oEvent) {
            const oInput = oEvent.getSource();
            const oSel = this._getSelected();
            const iValue = parseInt(oInput.getValue() || 0, 10);
            const iSqty = this._model.getProperty("/sqty");

            if (!(iValue > 0) || iValue > oSel.Qty || iValue < iSqty) {
                oInput.setValue(this._model.getProperty("/pqty"));
                return this._error("msgInvalidPQty");
            }
            this._model.setProperty("/pqty", iValue);
            oInput.setValue(iValue);
        },

        onDestHUSubmit(oEvent) {
            const oInput = oEvent.getSource();
            const sHU = oInput.getValue().trim();
            const oSel = this._getSelected();
            const iSqty = this._model.getProperty("/sqty");
            const iPqty = this._model.getProperty("/pqty");

            if (!oSel) { return this._error("msgSelectProduct"); }
            if (!/^H\d+$/.test(sHU)) { return this._error("msgInvalidHUFormat"); }
            if (this._scannedHUs.includes(sHU)) { return this._error("msgHUAlreadyScanned"); }
            if (iSqty >= iPqty) { return this._warn("msgPlannedReached"); }

            this._scannedHUs.push(sHU);
            this._model.setProperty("/sqty", iSqty + 1);
            const aHistory = this._model.getProperty("/history");
            aHistory.unshift({
                hu: sHU,
                product: oSel.Product,
                batch: oSel.Batch,
                time: new Date().toLocaleTimeString()
            });
            this._model.setProperty("/history", aHistory);
            oInput.setValue("");

            if (iSqty + 1 === iPqty) {
                this._success("msgPlannedScanned");
                this._focus("destBinInput");
            } else {
                this._info("msgHUScanned", [iSqty + 1, iPqty]);
            }
        },

        onDestBinSubmit(oEvent) {
            const oInput = oEvent.getSource();
            const oSel = this._getSelected();
            const iSqty = this._model.getProperty("/sqty");
            const iPqty = this._model.getProperty("/pqty");

            if (!oSel) { return this._error("msgSelectProduct"); }
            if (iSqty !== iPqty) { return this._error("msgCountMismatch"); }
            if (oInput.getValue().trim() !== oSel.Destbin) {
                return this._error("msgBinMismatch", [oSel.Destbin]);
            }

            this._lines.find((oLine) => oLine.Tanum === oSel.Tanum && oLine.Tapos === oSel.Tapos).Qty -= iPqty;
            this._resetSelection();

            if (this._lines.every((oLine) => oLine.Qty <= 0)) {
                this._success("msgCompleted");
                setTimeout(() => this._finish(), 1500);
            } else {
                this._success("msgPosted", [iPqty]);
                this._focus("eanInput");
            }
        },

        _finish() {
            this._lines = [];
            this._model.setProperty("/screen", "scan");
            this._model.setProperty("/pickHU", "");
            this._focus("pickHUInput");
        }
    });
});

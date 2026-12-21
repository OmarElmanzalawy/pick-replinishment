sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/Fragment",
    "sap/ui/model/json/JSONModel"
], (Controller, Fragment, JSONModel) => {
    "use strict";

    // Static data for now - to be replaced by a service layer later.
    const VALID_PICK_HU = "PHU1";
    const SOURCE_BIN = "BIN0005";
    const getStaticLines = () => [
        { id: 1, product: "Prod1", desc: "Nescafe Gold Instant Coffee 200g Jar gposaehgposahgeposahegpohsaegpohsapgehw", batch: "Batch1", qty: 4, ean: "E1", dbin: "BIN1001", uom: "ICS" },
        { id: 2, product: "Prod1", desc: "Nescafe Gold Instant Coffee 200g Jar", batch: "Batch2", qty: 5, ean: "E1", dbin: "BIN1001", uom: "ICS" },
        { id: 3, product: "Prod2", desc: "KitKat 4 Finger Chocolate Wafer Bar 41.5g", batch: "Batch3", qty: 3, ean: "E2", dbin: "BIN1001", uom: "ICS" }
    ];

    return Controller.extend("pickreplinishment.controller.View1", {
        onInit() {
            this._lines = getStaticLines();
            this._scannedHUs = [];
            this._messageTimer = null;

            this._model = new JSONModel({
                screen: "scan",
                pickHU: "",
                sourceBin: SOURCE_BIN,
                selected: [],
                sqty: 0,
                pqty: 0,
                history: [],
                pickItems: [],
                eanItems: [],
                message: { type: "Information", text: "" }
            });
            this.getView().setModel(this._model, "view");
            this._info();
        },

        /* ---------- helpers ---------- */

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

        _openLines() {
            return this._lines.filter((oLine) => oLine.qty > 0);
        },

        _selectLine(oLine) {
            this._scannedHUs = [];
            this._model.setProperty("/history", []);
            this._model.setProperty("/selected", [{ ...oLine }]);
            this._model.setProperty("/sqty", 0);
            this._model.setProperty("/pqty", oLine.qty);
            this._focus("destHUInput");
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

        _closeDialog(sName) {
            this._dialogs?.[sName]?.then((oDialog) => oDialog.close());
        },

        /* ---------- screen 1 ---------- */

        onAnyInput() {
            if (this._model.getProperty("/message/type") !== "Information") {
                this._info();
            }
        },

        onPickHUSubmit(oEvent) {
            const oInput = oEvent.getSource();
            if (oInput.getValue().trim() !== VALID_PICK_HU) {
                return this._error("msgInvalidPickHU");
            }
            this._model.setProperty("/pickHU", VALID_PICK_HU);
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
            this._closeDialog("pick");
        },

        onClosePickItems() {
            this._closeDialog("pick");
        },

        onEANSubmit(oEvent) {
            const oInput = oEvent.getSource();
            const sEAN = oInput.getValue().trim();
            const aMatches = this._openLines().filter((oLine) => oLine.ean === sEAN);
            oInput.setValue("");

            if (!sEAN || aMatches.length === 0) {
                return this._error("msgInvalidEAN");
            }
            if (aMatches.length === 1) {
                return this._selectLine(aMatches[0]);
            }
            this._model.setProperty("/eanItems", aMatches);
            this._openDialog("ean", "EanItemsDialog");
        },

        onEanItemSelected(oEvent) {
            const oLine = oEvent.getParameter("listItem").getBindingContext("view").getObject();
            this._selectLine(oLine);
            this._closeDialog("ean");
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

            if (!(iValue > 0) || iValue > oSel.qty || iValue < iSqty) {
                oInput.setValue(this._model.getProperty("/pqty"));
                return this._error("msgInvalidPQty");
            }
            this._model.setProperty("/pqty", iValue);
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
                product: oSel.product,
                batch: oSel.batch,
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
            if (oInput.getValue().trim() !== oSel.dbin) {
                return this._error("msgBinMismatch", [oSel.dbin]);
            }

            this._lines.find((oLine) => oLine.id === oSel.id).qty -= iPqty;
            this._resetSelection();

            if (this._lines.every((oLine) => oLine.qty <= 0)) {
                this._success("msgCompleted");
                setTimeout(() => this._finish(), 1500);
            } else {
                this._success("msgPosted", [iPqty]);
                this._focus("eanInput");
            }
        },

        _finish() {
            this._lines = getStaticLines();
            this._model.setProperty("/screen", "scan");
            this._model.setProperty("/pickHU", "");
            this._focus("pickHUInput");
        }
    });
});

/*global QUnit*/

sap.ui.define([
	"pickreplinishment/controller/View1.controller"
], function (Controller) {
	"use strict";

	QUnit.module("View1 Controller");

	QUnit.test("The controller can be instantiated", function (assert) {
		var oAppController = new Controller();
		assert.ok(oAppController);
	});

});

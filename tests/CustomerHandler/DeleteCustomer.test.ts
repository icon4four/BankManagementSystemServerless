import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.CUSTOMERS_TABLE = "customers";
process.env.ACCOUNTS_TABLE = "accounts";

describe("Delete Customer Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const event = {
        pathParameters: {
            customerId: "1001",
        },
        requestContext: {
            authorizer: {
                claims: {
                    sub: "test-cognito-sub",
                },
            },
        },
    } as any;

    it("should deactivate the customer and all zero-balance accounts", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: {
                customerId: 1001,
                status: "ACTIVE",
                customer_archived: false,
            },
        });

        const GSItableValues = sandbox.stub().resolves({
            Items: [
                { accountId: 2001, balance: 0 },
                { accountId: 2002, balance: 0 },
            ],
        });

        const updateTableValues = sandbox.stub().resolves({});
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/deleteCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                    updateTableValues,
                },
                "../../src/utils/utils.js": {
                    groupName,role
                },
                // "../../src/utils/groupByRoleUtil.js": {
                //     role,
                // },
            },
        );

        const result = await handler(event);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(body.success).to.equal(true);
        expect(body.data.customerId).to.equal(1001);
        expect(body.data.status).to.equal("INACTIVE");

        expect(getTableValue.calledOnceWith("customers", "customerId", 1001)).to.equal(true);
        expect(
            GSItableValues.calledOnceWith(
                "accounts",
                "CustomerIdIndex",
                "customerId",
                1001,
            ),
        ).to.equal(true);

        // Two account updates, followed by one customer update.
        expect(updateTableValues.callCount).to.equal(3);
    });

    it("should return 403 when the user's role is not authorized", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: {
                customerId: 1001,
                status: "ACTIVE",
                customer_archived: false,
            },
        });

        const GSItableValues = sandbox.stub();
        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(false);

        const { handler } = await esmock(
            "../../src/lambda/customers/deleteCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                    updateTableValues,
                },
                "../../src/utils/utils.js": {
                    groupName,role
                },
                // "../../src/utils/groupByRoleUtil.js": {
                //     role,
                // },
            },
        );

        const result = await handler(event);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(403);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal("You are not authorised to edit this customer");
        expect(GSItableValues.called).to.equal(false);
        expect(updateTableValues.called).to.equal(false);
    });

    it("should return 400 when the customer is already inactive", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: {
                customerId: 1001,
                status: "INACTIVE",
                customer_archived: false,
            },
        });

        const GSItableValues = sandbox.stub();
        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/deleteCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                    updateTableValues,
                },
                "../../src/utils/utils.js": {
                    groupName,role
                },
                // "../../src/utils/groupByRoleUtil.js": {
                //     role,
                // },
            },
        );

        const result = await handler(event);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(400);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal("Customer is already inactive.");
        expect(GSItableValues.called).to.equal(false);
        expect(updateTableValues.called).to.equal(false);
    });

    it("should return 400 when an account has a non-zero balance", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: {
                customerId: 1001,
                status: "ACTIVE",
                customer_archived: false,
            },
        });

        const GSItableValues = sandbox.stub().resolves({
            Items: [
                { accountId: 2001, balance: 0 },
                { accountId: 2002, balance: 50 },
            ],
        });

        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/deleteCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                    updateTableValues,
                },
                "../../src/utils/utils.js": {
                    groupName,role
                },
                // "../../src/utils/groupByRoleUtil.js": {
                //     role,
                // },
            },
        );

        const result = await handler(event);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(400);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal(
            "Customer cannot be deactivated because one or more accounts have a balance.",
        );
        expect(updateTableValues.called).to.equal(false);
    });

    it("should return 500 when a dependency throws an error", async function () {
        const getTableValue = sandbox.stub().rejects(new Error("DynamoDB failure"));
        const GSItableValues = sandbox.stub();
        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/deleteCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                    updateTableValues,
                },
                "../../src/utils/utils.js": {
                    groupName,role
                },
                // "../../src/utils/groupByRoleUtil.js": {
                //     role,
                // },
            },
        );

        const result = await handler(event);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal("DynamoDB failure");
    });
});
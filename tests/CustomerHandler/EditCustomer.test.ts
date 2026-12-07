import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.CUSTOMERS_TABLE = "customers";

describe("Edit Customer Lambda", function () {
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
        body: JSON.stringify({
            firstName: "Asha",
            phone: "9876543210",
        }),
    } as any;

    it("should update the customer when valid fields are provided", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: {
                customerId: 1001,
                firstName: "Asha",
                status: "ACTIVE",
            },
        });

        const updateTableValues = sandbox.stub().resolves({
            Attributes: {
                customerId: 1001,
                firstName: "Asha",
                phone: "9876543210",
            },
        });

        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/editCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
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
        expect(body.message).to.equal("Customer updated successfully");
        expect(body.customer.customerId).to.equal(1001);

        expect(getTableValue.calledOnceWith("customers", "customerId", 1001)).to.equal(true);
        expect(updateTableValues.calledOnce).to.equal(true);

        const [tableName, key, updates] = updateTableValues.firstCall.args;
        expect(tableName).to.equal("customers");
        expect(key).to.deep.equal({ customerId: 1001 });
        expect(updates.firstName).to.equal("Asha");
        expect(updates.phone).to.equal("9876543210");
        expect(updates).to.have.property("updatedAt");
    });

    it("should return 403 when the user's role is not authorized", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: { customerId: 1001 },
        });

        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(false);

        const { handler } = await esmock(
            "../../src/lambda/customers/editCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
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
        expect(updateTableValues.called).to.equal(false);
    });

    it("should return 400 when the request body is missing", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: { customerId: 1001 },
        });

        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/editCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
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

        const result = await handler({ ...event, body: null });
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(400);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal("Request body is required");
        expect(updateTableValues.called).to.equal(false);
    });

    it("should return 400 when no allowed fields are provided", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: { customerId: 1001 },
        });

        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/editCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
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

        const result = await handler({
            ...event,
            body: JSON.stringify({ email: "new@example.com" }),
        });
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(400);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal("No valid fields provided for update");
        expect(updateTableValues.called).to.equal(false);
    });

    it("should return 500 when a dependency throws an error", async function () {
        const getTableValue = sandbox.stub().rejects(new Error("DynamoDB failure"));
        const updateTableValues = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/customers/editCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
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
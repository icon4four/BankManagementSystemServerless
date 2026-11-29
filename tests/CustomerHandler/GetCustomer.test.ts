import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.CUSTOMERS_TABLE = "customers";

describe("Get Customers Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const event = {
        requestContext: {
            authorizer: {
                claims: {
                    "cognito:groups": "ADMIN",
                },
            },
        },
    } as any;

    it("should retrieve customers successfully for ADMIN", async function () {
        const customers = [
            { customerId: 1001, firstName: "Asha", lastName: "Ravi" },
            { customerId: 1002, firstName: "Ravi", lastName: "Kumar" },
        ];

        const tableValue = sandbox.stub().resolves({
            Items: customers,
        });

        const groupName = sandbox.stub().returns(["ADMIN"]);

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomers.js",
            {
                "../../src/services/dynamodbService.js": {
                    tableValue,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal(
            "Customers retrieved successfully.",
        );
        expect(responseBody.data).to.deep.equal(customers);

        expect(groupName.calledOnceWith(event.requestContext.authorizer.claims))
            .to.equal(true);
        expect(tableValue.calledOnceWith("customers")).to.equal(true);
    });

    it("should return 403 when the user is not ADMIN", async function () {
        const tableValue = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomers.js",
            {
                "../../src/services/dynamodbService.js": {
                    tableValue,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(403);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal(
            "You are not authorised to view all customers.",
        );

        expect(groupName.calledOnce).to.equal(true);
        expect(tableValue.called).to.equal(false);
    });

    it("should return an empty data array when the table result has no Items", async function () {
        const tableValue = sandbox.stub().resolves({});
        const groupName = sandbox.stub().returns(["ADMIN"]);

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomers.js",
            {
                "../../src/services/dynamodbService.js": {
                    tableValue,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.data).to.deep.equal([]);

        expect(tableValue.calledOnceWith("customers")).to.equal(true);
    });

    it("should return 500 when retrieving customers fails", async function () {
        const tableValue = sandbox
            .stub()
            .rejects(new Error("DynamoDB request failed"));

        const groupName = sandbox.stub().returns(["ADMIN"]);

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomers.js",
            {
                "../../src/services/dynamodbService.js": {
                    tableValue,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("DynamoDB request failed");

        expect(tableValue.calledOnceWith("customers")).to.equal(true);
    });
});
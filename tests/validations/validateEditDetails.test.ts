
import { describe, it } from "mocha";
import { expect } from "chai";
import { validation } from "../../src/validations/validateEditDetails.js";

describe("Validate Edit Details", function () {

    const allowedFields = [
        "firstName",
        "lastName",
        "address",
        "phone",
    ];

    const expectFailure = (
        result: any,
        message: string,
        statusCode: number,
    ) => {
        expect(result.success).to.equal(false);
        expect(result.error).to.exist;
        expect(result.error.statusCode).to.equal(statusCode);

        const body = JSON.parse(result.error.body);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal(message);
    };

    it("should return an error when request body is null", function () {
        const result = validation(null, allowedFields);

        expectFailure(
            result,
            "Request body is required",
            400,
        );
    });

    it("should return an error when request body is empty", function () {
        const result = validation("", allowedFields);

        expectFailure(
            result,
            "Request body is required",
            400,
        );
    });

    it("should return an error when request body contains invalid JSON", function () {
        const result = validation("{ invalid json }", allowedFields);

        expectFailure(
            result,
            "Invalid JSON request body",
            400,
        );
    });

    it("should return an error when no allowed fields are provided", function () {
        const result = validation(
            JSON.stringify({
                email: "test@example.com",
                age: 25,
            }),
            allowedFields,
        );

        expectFailure(
            result,
            "No valid fields provided for update",
            400,
        );
    });

    it("should return an error when request body is an empty object", function () {
        const result = validation("{}", allowedFields);

        expectFailure(
            result,
            "No valid fields provided for update",
            400,
        );
    });

    it("should return only the allowed fields", function () {
        const result = validation(
            JSON.stringify({
                firstName: "John",
                lastName: "Smith",
                email: "john@example.com",
            }),
            allowedFields,
        );

        expect(result.success).to.equal(true);

        if (result.success) {
            expect(result.updates).to.deep.equal({
                firstName: "John",
                lastName: "Smith",
            });
        }
    });

    it("should successfully validate a single allowed field", function () {
        const result = validation(
            JSON.stringify({
                address: "Bengaluru",
            }),
            allowedFields,
        );

        expect(result.success).to.equal(true);

        if (result.success) {
            expect(result.updates).to.deep.equal({
                address: "Bengaluru",
            });
        }
    });

    it("should preserve allowed fields with null, false, and zero values", function () {
        const result = validation(
            JSON.stringify({
                firstName: null,
                phone: 0,
                lastName: false,
            }),
            allowedFields,
        );

        expect(result.success).to.equal(true);

        if (result.success) {
            expect(result.updates).to.deep.equal({
                firstName: null,
                phone: 0,
                lastName: false,
            });
        }
    });

    it("should return an error when allowedFields is empty", function () {
        const result = validation(
            JSON.stringify({
                firstName: "John",
            }),
            [],
        );

        expectFailure(
            result,
            "No valid fields provided for update",
            400,
        );
    });
});
